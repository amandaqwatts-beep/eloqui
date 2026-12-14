/**
 * audioPlayer.ts — the LISTEN-AND-LEARN loop, now a thin adapter over the ONE
 * playback core (audioCore.ts — audio-overhaul-v2 Parts 1+2). The public API
 * (createAudioLoop / AudioLoopConfig / AudioLoopState) is unchanged so
 * AudioPlayerScreen + SleepAudioScreen compile untouched; the ENGINE is the
 * unified controller:
 *
 *   - Completion is EVENT-driven (the current item's VoiceHandle resolves),
 *     not a `speechSynthesis.speaking` poll. The old poll was the English
 *     regression after #156 (Part 1): its done-check saw `speaking === false`
 *     while an English utterance was still pending on a cold remote voice and
 *     cut the item before it sounded; for synth items it consulted a guessed
 *     `isSynthPlaying()` window instead of the buffer's actual end.
 *   - The loop is therefore synth-aware BY CONSTRUCTION: Latin items play our
 *     in-house voice (speechSynth.ts) when the engine is active; English items
 *     play the ladder; both report their real end the same way.
 *   - pause()/resume() are native (the controller freezes the deadline and the
 *     queue position), so Sleep Audio's pause no longer tears down the player.
 */

import { createPlayback, toSpeechItem, type PlaybackProfile, type SpeechItem } from "~/engine/audioCore";
import type { LatinMode } from "~/engine/ipaConverter";

export interface AudioLoopItem { text: string; language: "latin" | "english" }

/**
 * Cleanup contract: the loop does NOT self-clean. Consumers MUST call
 * `stop()` on unmount (see AudioPlayerScreen's effect pattern) — navigation
 * away ⇒ unmount ⇒ stop() ⇒ audio stops and timers clear. `stop()` is
 * idempotent, and `start()` cancels any in-flight audio first, so
 * StrictMode double-mount is safe (existing behavior, sleep-audio-design.md §11).
 */
export interface AudioLoopConfig {
  items: (string | AudioLoopItem)[];
  includeEnglish?: boolean;
  repeatEach?: number;
  pauseBetweenMs?: number;
  loopForever?: boolean;
  lang?: string;
  rate?: number;
  /** NEW (sleep audio §4): deadline measured from `start()`; 0/absent = no auto-stop. */
  autoStopAfterMs?: number;
  /** NEW: fires once when the DEADLINE stops the loop — never on manual `stop()`. */
  onComplete?: () => void;
  /** NEW: threaded to the voice stage (default "ecclesiastical"); fixes the Listen gap too. */
  pronMode?: LatinMode;
}

export interface AudioLoopState {
  playing: boolean;
  /** NEW (audioCore): true between pause() and resume(). */
  paused: boolean;
  currentItemIndex: number;
  currentRepeat: number;
  language?: "latin" | "english";
  /** NEW: wall-clock deadline set in `start()` when `autoStopAfterMs` present. */
  endsAt?: number;
  /** NEW: computed on read — `max(0, endsAt − now)`; frozen while paused. */
  remainingMs?: number;
}

function normalizeItems(items: (string | AudioLoopItem)[]): (string | SpeechItem)[] {
  return items.map((i) =>
    typeof i === "string"
      ? i
      : toSpeechItem({ text: i.text, lang: i.language === "english" ? "english" : "latin" }),
  );
}

export function createAudioLoop(config: AudioLoopConfig) {
  const profile: PlaybackProfile = {
    repeatEach: config.repeatEach,
    pauseBetweenMs: config.pauseBetweenMs,
    loopForever: config.loopForever,
    rate: config.rate,
    autoStopAfterMs: config.autoStopAfterMs,
    onComplete: config.onComplete,
    pronMode: config.pronMode,
  };
  const controller = createPlayback({ items: normalizeItems(config.items), profile });
  return {
    start: controller.start,
    stop: controller.stop,
    pause: controller.pause,
    resume: controller.resume,
    setRate: controller.setRate,
    setLoopForever: controller.setLoopForever,
    getState: () => {
      const s = controller.getState();
      const loopState: AudioLoopState = {
        playing: s.playing,
        paused: s.paused,
        currentItemIndex: s.currentItemIndex,
        currentRepeat: s.currentRepeat,
        language: s.language,
        endsAt: s.endsAt,
        remainingMs: s.remainingMs,
      };
      return loopState;
    },
    onStateChange: (cb: (s: AudioLoopState) => void) =>
      controller.onStateChange((s) => cb({ ...s })),
  };
}
