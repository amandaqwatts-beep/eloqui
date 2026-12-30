/**
 * audioCore.ts — Engine department: the ONE playback core (audio-overhaul-v2
 * Parts 1+2). Every listen mode is a PROFILE over this core, not a fork:
 *
 *   listen-and-learn (AudioPlayerScreen)  — normal loop, English glosses
 *   sleep            (SleepAudioScreen)   — slower rate, gentle pause, deadline
 *   recitation       (RecitationScreen)   — chanted pacing + user rate control
 *
 * The pipeline for ONE item is planner → voice → audio:
 *   planner  — Latin: planLatinWord inside speechSynth (macrons, §§9–13 stress);
 *              English: plain text (Part 3's neural voice slots in here)
 *   voice    — startLatinVoice / startEnglishVoice (speech.ts): our synth or
 *              the Web-Speech ladder, both behind ONE VoiceHandle contract
 *   audio    — float32 buffer (synth) or the browser queue (ladder)
 *
 * Completion is EVENT-driven: the controller advances when the current item's
 * VoiceHandle resolves — never on a `speechSynthesis.speaking` poll. That poll
 * was the English-voice regression after #156 (Part 1 root cause): its
 * done-check saw `speaking === false` while an English utterance was still
 * pending on a cold remote voice and cut the item before it sounded; for synth
 * items it depended on a guessed `isSynthPlaying()` window instead of the
 * buffer's actual end. With per-item completion events, every English/mixed
 * surface plays each item to its real end (asserted in audioCore.test.ts).
 *
 * Pure engine module: zero JSX, zero rendering. `window` is only touched via
 * the voice stage and standard timers, so tests can install a fake environment.
 */

import { startLatinVoice, startEnglishVoice, stopSpeech, prefetchVoice, type VoiceHandle } from "~/engine/speech";
import type { LatinMode } from "~/engine/ipaConverter";

export type SpeechLang = "latin" | "english";

/** ONE item shape for every mode. Strings are Latin (legacy loop configs). */
export interface SpeechItem {
  text: string;
  lang: SpeechLang;
}

export function toSpeechItem(item: string | SpeechItem): SpeechItem {
  return typeof item === "string" ? { text: item, lang: "latin" } : item;
}

// ── Voice stage (planner → voice → audio) ─────────────────────────

export interface VoiceOptions {
  /** Pronunciation mode for Latin (default "ecclesiastical"). */
  mode?: LatinMode;
  /** Speech-rate multiplier (Web-Speech-style: 1 = native, 0.85 slower). */
  rate?: number;
  /**
   * Verbatim override for the browser-LADDER path only (vocab tables speak
   * exactly the respelling shown in the Pronunciation column). The synth path
   * always parses the real Latin (macrons honored).
   */
  fallbackSpokenText?: string;
}

/** Start ONE item's playback. Returns the handle with the real completion. */
export function startVoice(item: SpeechItem, opts: VoiceOptions = {}): VoiceHandle {
  if (item.lang === "latin") {
    return startLatinVoice(item.text, opts.mode ?? "ecclesiastical", opts.rate, opts.fallbackSpokenText);
  }
  return startEnglishVoice(item.text, opts.rate);
}

// ── Per-mode profiles (mode differences are profiles, not forks) ────

export interface PlaybackProfile {
  /** Repeats per item (listen-and-learn default 3; sleep default 2). */
  repeatEach?: number;
  /** Gap between utterances, ms (listen 800; sleep 1500 — gentle spacing). */
  pauseBetweenMs?: number;
  /** Loop the whole queue (listen's 🔁). */
  loopForever?: boolean;
  /** Voice rate (sleep = SPEECH_SLEEP_RATE slower; recitation user-controlled). */
  rate?: number;
  /** Wall-clock deadline from start(); 0/absent = play until stopped. */
  autoStopAfterMs?: number;
  /** Fires once when the DEADLINE (never a manual stop) ends playback. */
  onComplete?: () => void;
  /** Latin pronunciation mode threaded to the voice stage. */
  pronMode?: LatinMode;
}

/** Listen-and-learn cadence defaults (AudioPlayerScreen's prior knobs). */
export const LISTEN_PROFILE_DEFAULTS: PlaybackProfile = {
  repeatEach: 3,
  pauseBetweenMs: 800,
  rate: 0.85,
};

/** Sleep cadence defaults (sleep-audio-design.md §6: restful, unattended). */
export const SLEEP_PROFILE_DEFAULTS: PlaybackProfile = {
  repeatEach: 2,
  pauseBetweenMs: 1500,
  rate: 0.75,
};

/** Recitation cadence defaults (chanted pacing; rate is user-controlled). */
export const RECITATION_PROFILE_DEFAULTS: PlaybackProfile = {
  repeatEach: 1,
  pauseBetweenMs: 400,
  rate: 0.85,
};

// ── Controller state (ONE anatomy: play/pause/loop/rate/progress) ───

export interface PlaybackState {
  playing: boolean;
  /** True between pause() and resume(); the queue position is preserved. */
  paused: boolean;
  currentItemIndex: number;
  /** 1-based repeats of the current item. */
  currentRepeat: number;
  language?: SpeechLang;
  /** Wall-clock deadline (autoStopAfterMs); frozen while paused. */
  endsAt?: number;
  /** max(0, endsAt − now); frozen at the paused value while paused. */
  remainingMs?: number;
  itemCount: number;
}

export interface PlaybackController {
  start: () => void;
  stop: () => void;
  /** Stops the current utterance and preserves the queue position. */
  pause: () => void;
  /** Resumes from the preserved position (the current item replays). */
  resume: () => void;
  /** Rate change applies from the NEXT utterance (no mid-word tempo shifts). */
  setRate: (rate: number) => void;
  setLoopForever: (loop: boolean) => void;
  getState: () => PlaybackState;
  onStateChange: (cb: (s: PlaybackState) => void) => () => void;
}

/**
 * The ONE controller. `stop()` cancels audio + timers globally (stopSpeech) —
 * the pre-existing contract (audioPlayer's stop always did): while a mode runs,
 * the controller owns the app's audio output. `pause()` does the same but
 * preserves the position and freezes the deadline.
 */
export function createPlayback(config: {
  items: (string | SpeechItem)[];
  profile?: PlaybackProfile;
}): PlaybackController {
  const profile: PlaybackProfile = { ...config.profile };
  const items = config.items.map(toSpeechItem);
  const listeners = new Set<(s: PlaybackState) => void>();

  let state: PlaybackState = {
    playing: false,
    paused: false,
    currentItemIndex: 0,
    currentRepeat: 0,
    itemCount: items.length,
  };
  let timer: ReturnType<typeof setTimeout> | undefined;
  let pausedRemainingMs: number | undefined;
  let pausedMidItem = false; // pause() landed while an item was sounding
  let activeHandle: VoiceHandle | null = null;
  // The deadline struck while a word was in flight: after that word finishes,
  // the NEXT queue item plays ONCE as the session's sign-off, then the session
  // completes. (Sleep/unattended play never cuts a word mid-utterance, and the
  // mid-queue word the deadline caught is still heard — audioCore.test.ts
  // "SLEEP profile: … mid-queue words still heard".)
  let deadlineExitPending = false;

  const withRemaining = (s: PlaybackState): PlaybackState => {
    if (s.endsAt === undefined) return { ...s, remainingMs: undefined };
    if (s.paused) return { ...s, remainingMs: pausedRemainingMs ?? 0 };
    return { ...s, remainingMs: Math.max(0, s.endsAt - Date.now()) };
  };
  const emit = () => listeners.forEach((cb) => cb(withRemaining(state)));

  const clearTimer = () => {
    if (timer !== undefined) {
      clearTimeout(timer);
      timer = undefined;
    }
  };

  const finishPlayback = (fired: "stop" | "complete") => {
    clearTimer();
    stopSpeech();
    activeHandle = null;
    pausedMidItem = false;
    deadlineExitPending = false;
    state = {
      ...state,
      playing: false,
      paused: false,
      currentRepeat: 0,
      language: undefined,
      endsAt: undefined,
    };
    pausedRemainingMs = undefined;
    emit();
    if (fired === "complete") config.profile?.onComplete?.();
  };

  /** Advance/repeat/end decision — runs ONLY after an item truly ended. */
  const onItemEnded = () => {
    if (!state.playing || state.paused) return; // stopped or paused during playback
    if (state.endsAt !== undefined && Date.now() >= state.endsAt) {
      // Deadline struck. The session still owes its sign-off if this is the
      // first boundary past the deadline and the queue has a next item: the
      // word in flight was heard in full, its remaining repeats are skipped,
      // and the NEXT queue item plays ONCE (the mid-queue word the deadline
      // caught is still heard). Then — or when there is no next item — the
      // session completes exactly once.
      if (
        !deadlineExitPending &&
        !profile.loopForever &&
        state.currentItemIndex + 1 < items.length
      ) {
        deadlineExitPending = true;
        scheduleNext(state.currentItemIndex + 1);
        return;
      }
      state.playing = false;
      state.currentRepeat = 0;
      emit();
      finishPlayback("complete");
      return;
    }
    if (state.currentRepeat < (profile.repeatEach ?? 1)) {
      scheduleNext(state.currentItemIndex);
      return;
    }
    if (state.currentItemIndex + 1 < items.length) {
      scheduleNext(state.currentItemIndex + 1);
      return;
    }
    if (profile.loopForever) {
      scheduleNext(0);
      return;
    }
    finishPlayback("stop");
  };

  const scheduleNext = (itemIndex: number) => {
    // Staying on the SAME item is another REPEAT of it — the counter set by
    // speakCurrent must survive; only a NEW item resets the repeat count.
    if (itemIndex !== state.currentItemIndex) state.currentRepeat = 0;
    state.currentItemIndex = itemIndex;
    clearTimer();
    timer = setTimeout(speakCurrent, Math.max(0, profile.pauseBetweenMs ?? 800));
    emit();
  };

  /**
   * PRELOAD (owner bug 2026-12-28, report B "darn laggy"): while the CURRENT
   * item sounds, the NEXT one's neural render is already computed — its turn
   * then finds the buffer in the render cache and starts after just the
   * configured pause, instead of pause + on-demand WASM inference. Wraps to
   * the head only when the queue loops; best-effort and silent (speech.ts).
   */
  const prefetchNextItem = (index: number) => {
    const next = index + 1 < items.length ? index + 1 : profile.loopForever ? 0 : -1;
    if (next === -1) return;
    void prefetchVoice(items[next], { mode: profile.pronMode, rate: profile.rate });
  };

  const speakCurrent = (opts: { replay?: boolean } = {}) => {
    timer = undefined;
    if (!state.playing || state.paused || items.length === 0) return;
    // Deadline reached during the between-item pause → complete without
    // starting another word (sleep audio never wakes you with one more word).
    // EXCEPTION: the deadline's sign-off word (deadlineExitPending) is the ONE
    // word the session still owes after the deadline struck mid-item — it was
    // already mid-queue when the deadline passed.
    if (state.endsAt !== undefined && Date.now() >= state.endsAt && !deadlineExitPending) {
      finishPlayback("complete");
      return;
    }
    const item = items[state.currentItemIndex];
    if (!opts.replay) state.currentRepeat++;
    state.language = item.lang;
    emit();
    const handle = startVoice(item, { mode: profile.pronMode, rate: profile.rate });
    activeHandle = handle;
    handle.whenEnded.then(() => {
      if (activeHandle === handle) activeHandle = null;
      onItemEnded();
    });
    prefetchNextItem(state.currentItemIndex);
  };

  return {
    start: () => {
      stopSpeech();
      clearTimer();
      if (items.length === 0) return;
      deadlineExitPending = false;
      pausedRemainingMs = undefined;
      state = {
        playing: true,
        paused: false,
        currentItemIndex: 0,
        currentRepeat: 0,
        itemCount: items.length,
        endsAt: profile.autoStopAfterMs ? Date.now() + profile.autoStopAfterMs : undefined,
      };
      emit();
      speakCurrent();
    },
    stop: () => finishPlayback("stop"),
    pause: () => {
      if (!state.playing || state.paused) return;
      clearTimer();
      if (state.endsAt !== undefined) pausedRemainingMs = Math.max(0, state.endsAt - Date.now());
      state = { ...state, paused: true };
      pausedMidItem = activeHandle !== null;
      stopSpeech(); // stops the current voice; position preserved
      activeHandle = null;
      emit();
    },
    resume: () => {
      if (!state.playing || !state.paused) return;
      clearTimer();
      if (state.endsAt !== undefined) {
        state = { ...state, endsAt: Date.now() + (pausedRemainingMs ?? 0) };
      }
      pausedRemainingMs = undefined;
      state = { ...state, paused: false };
      emit();
      // A mid-item pause replays the SAME repeat of the current item; a pause
      // during the between-item gap simply starts the pending item.
      const replay = pausedMidItem;
      pausedMidItem = false;
      speakCurrent(replay ? { replay: true } : {});
    },
    setRate: (rate: number) => {
      if (typeof rate === "number" && rate > 0) profile.rate = rate;
    },
    setLoopForever: (loop: boolean) => {
      profile.loopForever = loop;
    },
    getState: () => withRemaining(state),
    onStateChange: (cb) => {
      listeners.add(cb);
      return () => listeners.delete(cb);
    },
  };
}

/**
 * Single-item entry for the point surfaces (vocab rows, drill cards,
 * recitation's model line, read-aloud buttons). Fire-and-forget like the old
 * speakLatin/speakEnglish — the handle carries the completion for callers
 * that want it.
 */
export function speakText(item: SpeechItem, opts: VoiceOptions = {}): VoiceHandle {
  return startVoice(item, opts);
}
