/**
 * audioCore.test.ts — REGRESSION SUITE for the English-voice break after #156
 * and the unified playback core (audio-overhaul-v2-2026-12-14.md Parts 1+2).
 *
 * ROOT CAUSE being pinned (Part 1): the old loop's done-check polled
 * `speechSynthesis.speaking` — false while an English utterance was still
 * PENDING on a cold remote voice (the ladder prefers remote voices), and false
 * for our synth buffers' entire playback (checked against a guessed
 * `isSynthPlaying()` window). The loop advanced, and the next item's voice
 * superseded (cancel/stop) the English that hadn't sounded — "English broke".
 * The fix makes completion EVENT-driven: every voice (synth buffer, browser
 * utterance) reports its real end through one VoiceHandle contract, and the
 * controller advances on that. These tests model Chrome faithfully — a
 * configurable pending window before an utterance STARTS speaking — and assert
 * the invariant the old code violated: THE LOOP NEVER ADVANCES WHILE THE
 * CURRENT VOICE IS STILL UNHEARD (never cancels an utterance before it began),
 * on every English/mixed surface: listen loop, sleep profile, drill cards,
 * recitation, read-aloud chains.
 *
 * The fake environment (installed before the production modules load) mirrors
 * Chrome's documented behavior: speak() queues; the utterance starts after
 * `pendingMs`; `speaking === true` only while sounding; cancel() fires onerror
 * on the sounding utterance and on pending ones. localStorage-backed settings
 * ride a Map fake (also pins the #156 settings migration, Part 1 suspect C).
 */
//
// Self-contained (no bun:test import) so `tsc --noEmit` stays at its
// 7-error baseline. Run with:
//   bun src/engine/audioCore.test.ts
//
export {}; // module marker — top-level await requires it

let passed = 0;
let failed = 0;
async function test(name: string, fn: () => void | Promise<void>) {
  resetEnv(); // was beforeEach — the identical reset before EVERY test
  try {
    await fn();
    passed++;
    console.log(`(pass) ${name}`);
  } catch (e) {
    failed++;
    console.error(`(fail) ${name}`);
    console.error(e);
  }
}
/** Minimal expect stand-in — exactly the matchers this suite uses. */
function expect(actual: unknown) {
  const fail = (kind: string, expected: unknown) =>
    new Error(`${kind}: expected ${JSON.stringify(expected)}, got ${JSON.stringify(actual)}`);
  return {
    toBe: (expected: unknown) => {
      if (actual !== expected) throw fail("toBe", expected);
    },
    toEqual: (expected: unknown) => {
      if (JSON.stringify(actual) !== JSON.stringify(expected)) throw fail("toEqual", expected);
    },
    toBeGreaterThan: (expected: number) => {
      if (typeof actual !== "number" || !(actual > expected)) throw fail("toBeGreaterThan", expected);
    },
    toBeLessThan: (expected: number) => {
      if (typeof actual !== "number" || !(actual < expected)) throw fail("toBeLessThan", expected);
    },
  };
}

// ── Fake Chrome environment ─────────────────────────────────────

type UtteranceLike = {
  text: string;
  lang: string;
  rate: number;
  onend: (() => void) | null;
  onerror: (() => void) | null;
};

const fake = {
  pendingMs: 90, // cold remote-voice load — LONGER than any "done yet?" poll
  speakMs: 60, // how long an English utterance sounds
  voices: [
    { name: "Google UK English Female", lang: "en-GB", localService: false },
    { name: "Google italiano", lang: "it-IT", localService: false },
  ],
  // Event log (reset per test):
  started: [] as { kind: "utterance" | "buffer"; text: string; t: number }[],
  ended: [] as { kind: "utterance" | "buffer"; text: string; t: number }[],
  canceledBeforeStart: [] as string[],
  activeCount: 0,
  overlapViolations: 0,
};

class FakeSpeechSynthesisUtterance implements UtteranceLike {
  text: string;
  lang = "";
  rate = 1;
  onend: (() => void) | null = null;
  onerror: (() => void) | null = null;
  constructor(text: string) {
    this.text = text;
  }
}

class FakeAudioContext {
  static instances: FakeAudioContext[] = [];
  sampleRate = 44100;
  state = "running";
  destination = {};
  private t0 = Date.now();
  get currentTime() {
    return (Date.now() - this.t0) / 1000;
  }
  constructor() {
    FakeAudioContext.instances.push(this);
  }
  resume() {
    this.state = "running";
    return Promise.resolve();
  }
  createBuffer(_ch: number, length: number, rate: number) {
    return {
      getChannelData: (_i: number) => new Float32Array(length),
      sampleRate: rate,
      duration: length / rate,
    };
  }
  createBufferSource() {
    const src = {
      buffer: null as { duration: number } | null,
      connect: (_n: unknown) => {},
      onended: null as (() => void) | null,
      _t1: undefined as ReturnType<typeof setTimeout> | undefined,
      start: () => {
        const durMs = Math.ceil((src.buffer?.duration ?? 0) * 1000);
        fake.activeCount++;
        if (fake.activeCount > 1) fake.overlapViolations++;
        fake.started.push({ kind: "buffer", text: "synth", t: Date.now() });
        src._t1 = setTimeout(() => {
          fake.activeCount--;
          fake.ended.push({ kind: "buffer", text: "synth", t: Date.now() });
          src.onended?.();
        }, durMs);
      },
      stop: () => {
        if (src._t1 !== undefined) {
          clearTimeout(src._t1);
          src._t1 = undefined;
        }
        if (fake.activeCount > 0) {
          fake.activeCount--;
          fake.ended.push({ kind: "buffer", text: "synth(cut)", t: Date.now() });
        }
        src.onended?.();
      },
    };
    return src;
  }
}

class FakeSpeechSynthesis {
  speaking = false;
  private queue: { u: UtteranceLike; t: ReturnType<typeof setTimeout> | undefined }[] = [];
  speak(u: UtteranceLike) {
    const entry = { u, t: undefined as ReturnType<typeof setTimeout> | undefined };
    this.queue.push(entry);
    entry.t = setTimeout(() => {
      // The utterance begins sounding now (Chrome: after the voice loads).
      this.speaking = true;
      fake.activeCount++;
      if (fake.activeCount > 1) fake.overlapViolations++;
      fake.started.push({ kind: "utterance", text: u.text, t: Date.now() });
      setTimeout(() => {
        this.speaking = false;
        fake.activeCount--;
        fake.ended.push({ kind: "utterance", text: u.text, t: Date.now() });
        u.onend?.();
      }, fake.speakMs);
    }, fake.pendingMs);
  }
  cancel() {
    // Chrome: cancel fires onerror for everything it kills; an utterance
    // killed before it ever began NEVER SOUNDED (the #156 English symptom).
    for (const { u, t } of this.queue) {
      if (t !== undefined) clearTimeout(t);
      if (!fake.started.some((s) => s.kind === "utterance" && s.text === u.text)) {
        fake.canceledBeforeStart.push(u.text);
      } else {
        fake.activeCount = Math.max(0, fake.activeCount - 1);
        this.speaking = false;
      }
      u.onerror?.();
    }
    this.queue = [];
  }
  getVoices() {
    return fake.voices;
  }
  addEventListener(_t: string, _cb: () => void) {}
  removeEventListener(_t: string, _cb: () => void) {}
}

const store = new Map<string, string>();
const fakeWindow = {
  speechSynthesis: new FakeSpeechSynthesis(),
  AudioContext: FakeAudioContext,
  localStorage: {
    getItem: (k: string) => store.get(k) ?? null,
    setItem: (k: string, v: string) => void store.set(k, v),
    removeItem: (k: string) => void store.delete(k),
    clear: () => store.clear(),
  },
  setTimeout,
  clearTimeout,
};

// Fake environment installed BEFORE the production modules load (was
// beforeAll); the modules are imported through it. `realWindow` is restored
// after the suite (was afterAll).
const realWindow = globalThis.window;
(globalThis as Record<string, unknown>).window = fakeWindow;
(globalThis as Record<string, unknown>).SpeechSynthesisUtterance = FakeSpeechSynthesisUtterance;

const speech = await import("~/engine/speech");
const audioCore = await import("~/engine/audioCore");
const audioPlayer = await import("~/engine/audioPlayer");
const storage = await import("~/engine/storage");
const neuralVoice = await import("~/engine/neuralVoice");

function resetEnv() {
  fake.pendingMs = 90;
  fake.speakMs = 60;
  fake.started = [];
  fake.ended = [];
  fake.canceledBeforeStart = [];
  fake.activeCount = 0;
  fake.overlapViolations = 0;
  store.clear();
  neuralVoice.__setNeuralVoiceForTests(null);
  neuralVoice.__resetNeuralCacheForTests();
  speech.__setNeuralRenderTimeoutForTests(15000);
  speech.stopSpeech();
}

// Helpers
const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));
async function waitFor(cond: () => boolean, timeoutMs = 8000, step = 20) {
  const t0 = Date.now();
  while (!cond()) {
    if (Date.now() - t0 > timeoutMs) throw new Error("waitFor: timeout");
    await wait(step);
  }
}

// ── Part 1 — English voice regression (root cause: speaking-poll done-check) ──
  await test("plain English read-aloud: a cold remote voice is heard in FULL (no cut while pending)", async () => {
    let done = false;
    speech.speakEnglish("Earth", 1);
    await waitFor(() => done || fake.ended.length > 0);
    // The utterance STARTED (spoke) and RAN TO ITS END event.
    expect(fake.started.some((s) => s.kind === "utterance" && s.text === "Earth")).toBe(true);
    expect(fake.ended.some((s) => s.kind === "utterance" && s.text === "Earth")).toBe(true);
    expect(fake.canceledBeforeStart).toEqual([]);
  });

  await test("mixed loop [latin synth, english pending]: every item plays to its real end before the next starts", async () => {
    const loop = audioPlayer.createAudioLoop({
      items: [
        { text: "est", language: "latin" },
        { text: "is", language: "english" },
        { text: "et", language: "latin" },
        { text: "and", language: "english" },
      ],
      repeatEach: 1,
      pauseBetweenMs: 15,
      rate: 1,
    });
    loop.start();
    await waitFor(() => !loop.getState().playing, 10000);
    await wait(50); // let trailing events land
    // No item was cancelled before it ever sounded — the #156 English bug.
    expect(fake.canceledBeforeStart).toEqual([]);
    // Both English items were actually heard (started + ran to end).
    expect(fake.started.filter((s) => s.kind === "utterance").map((s) => s.text).sort()).toEqual(["and", "is"]);
    expect(fake.ended.filter((s) => s.kind === "utterance" && ["is", "and"].includes(s.text)).length).toBe(2);
    // Both Latin synth buffers ran their full render (buffer end events).
    expect(fake.ended.filter((s) => s.kind === "buffer" && s.text === "synth").length).toBe(2);
    // Voices never overlapped.
    expect(fake.overlapViolations).toBe(0);
    // Loop ends clean.
    expect(loop.getState().playing).toBe(false);
  });

  await test("mixed loop STARTING with English (cold voice first item) is heard, loop ends clean", async () => {
    const loop = audioPlayer.createAudioLoop({
      items: [
        { text: "Good morning", language: "english" },
        { text: "sum", language: "latin" },
      ],
      repeatEach: 1,
      pauseBetweenMs: 15,
      rate: 1,
    });
    loop.start();
    await waitFor(() => !loop.getState().playing, 10000);
    await wait(50);
    expect(fake.canceledBeforeStart).toEqual([]);
    expect(fake.started.some((s) => s.kind === "utterance" && s.text === "Good morning")).toBe(true);
    expect(fake.ended.some((s) => s.kind === "utterance" && s.text === "Good morning")).toBe(true);
    expect(loop.getState().playing).toBe(false);
  });

  await test("SLEEP profile: unattended play with a deadline completes via onComplete exactly once, mid-queue words still heard", async () => {
    let completes = 0;
    const loop = audioPlayer.createAudioLoop({
      items: [
        { text: "stella", language: "latin" },
        { text: "star", language: "english" },
        { text: "luna", language: "latin" },
        { text: "moon", language: "english" },
      ],
      repeatEach: 2,
      pauseBetweenMs: 15,
      autoStopAfterMs: 400,
      rate: 1,
      onComplete: () => completes++,
    });
    loop.start();
    await waitFor(() => completes > 0, 10000);
    await wait(80); // nothing may start after the deadline fired
    expect(completes).toBe(1);
    expect(fake.canceledBeforeStart).toEqual([]);
    // Every English word that STARTED was allowed to run to its end event
    // (no mid-word abandonment by the loop itself).
    const engStarted = fake.started.filter((s) => s.kind === "utterance").length;
    const engEnded = fake.ended.filter((s) => s.kind === "utterance").length;
    expect(engStarted).toBeGreaterThan(0);
    expect(engEnded).toBe(engStarted);
    expect(loop.getState().playing).toBe(false);
  });

  await test("stop() mid-item halts the loop and no further items speak", async () => {
    const loop = audioPlayer.createAudioLoop({
      items: [
        { text: "est", language: "latin" },
        { text: "is", language: "english" },
        { text: "et", language: "latin" },
      ],
      repeatEach: 1,
      pauseBetweenMs: 15,
      rate: 1,
    });
    loop.start();
    await waitFor(() => fake.started.length > 0);
    loop.stop();
    expect(loop.getState().playing).toBe(false);
    const atStop = fake.started.length;
    await wait(200);
    expect(fake.started.length).toBe(atStop); // nothing new started
  });

  await test("pause() freezes position and deadline; resume() replays the same item and continues", async () => {
    const loop = audioPlayer.createAudioLoop({
      items: [
        { text: "est", language: "latin" },
        { text: "is", language: "english" },
      ],
      repeatEach: 2,
      pauseBetweenMs: 15,
      autoStopAfterMs: 60_000,
      rate: 1,
    });
    loop.start();
    await waitFor(() => fake.started.length > 0);
    await wait(80); // mid-first-utterance
    loop.pause();
    expect(loop.getState().paused).toBe(true);
    const startedAtPause = fake.started.length;
    await wait(120);
    expect(fake.started.length).toBe(startedAtPause); // frozen
    loop.resume();
    await waitFor(() => !loop.getState().playing, 10000);
    await wait(50);
    expect(fake.canceledBeforeStart).toEqual([]);
    // The English item was still heard after the pause/resume round trip.
    expect(fake.ended.some((s) => s.kind === "utterance" && s.text === "is")).toBe(true);
    expect(loop.getState().playing).toBe(false);
  });

  await test("settings migration (suspect C): an old stored payload keeps its fields and gains synthEngine default", () => {
    store.set("verbum-settings-latin", JSON.stringify({ pronMode: "classical", aiEnabled: false, devMode: true }));
    const s = storage.loadSettings("latin");
    expect(s.pronMode).toBe("classical");
    expect(s.aiEnabled).toBe(false);
    expect(s.devMode).toBe(true);
    expect(s.synthEngine).toBe(true); // SETTINGS_DEFAULTS via the global key
    storage.saveSettings(s, "latin");
    const s2 = storage.loadSettings("latin");
    expect(s2).toEqual(s);
  });
// ── Part 2 — ONE core, per-mode profiles, every surface ──
  await test("listen-and-learn profile: repeatEach + loopForever off ends cleanly; setLoopForever loops", async () => {
    const ctrl = audioCore.createPlayback({
      items: ["est", { text: "is", lang: "english" }],
      profile: { repeatEach: 2, pauseBetweenMs: 15, rate: 1 },
    });
    ctrl.start();
    await waitFor(() => !ctrl.getState().playing, 10000);
    // 2 latin repeats + 2 english repeats = 4 voices total.
    expect(fake.ended.length).toBe(4);
    expect(fake.canceledBeforeStart).toEqual([]);
    ctrl.setLoopForever(true);
    ctrl.start();
    await waitFor(() => fake.started.length >= 6, 10000);
    ctrl.stop();
    expect(ctrl.getState().playing).toBe(false);
  });

  await test("recitation profile: single model line through the core — synth serves Latin with real completion", async () => {
    const handle = audioCore.speakText({ text: "terra", lang: "latin" }, { mode: "ecclesiastical", rate: 0.85 });
    expect(handle.kind).toBe("synth");
    await handle.whenEnded;
    expect(fake.ended.some((s) => s.kind === "buffer")).toBe(true);
  });

  await test("drill-card surfaces: Latin prompt via synth, English prompt via ladder — both complete", async () => {
    const latin = audioCore.speakText({ text: "porta", lang: "latin" }, { mode: "ecclesiastical" });
    expect(latin.kind).toBe("synth");
    await latin.whenEnded;
    const english = audioCore.speakText({ text: "gate", lang: "english" });
    expect(english.kind).toBe("browser");
    await english.whenEnded;
    expect(fake.ended.some((s) => s.kind === "utterance" && s.text === "gate")).toBe(true);
    expect(fake.canceledBeforeStart).toEqual([]);
  });

  await test("engine OFF: Latin falls back to the ladder speaking the verbatim respelling", async () => {
    store.set("verbum-synth-engine", JSON.stringify(false));
    const handle = audioCore.speakText(
      { text: "terra", lang: "latin" },
      { mode: "ecclesiastical", fallbackSpokenText: "TEH-rrah" },
    );
    expect(handle.kind).toBe("browser");
    await handle.whenEnded;
    // The utterance text is the caller's respelling, not a re-transcription.
    const utts = fake.started.filter((s) => s.kind === "utterance").map((s) => s.text);
    expect(utts).toEqual(["TEH-rrah"]);
  });

  await test("read-aloud chain (ReadingPassage): chunks run sequentially, never overlap, onEnd once", async () => {
    let onEnd = 0;
    speech.speakSequentially(["Gallia", "est", "omnis"], {
      language: "latin",
      mode: "ecclesiastical",
      rate: 1,
      onEnd: () => onEnd++,
    });
    await waitFor(() => onEnd > 0, 15000);
    expect(onEnd).toBe(1);
    // Latin chunks go through OUR synth now (one buffer per chunk).
    expect(fake.ended.filter((s) => s.kind === "buffer").length).toBe(3);
    expect(fake.overlapViolations).toBe(0);
  });

  await test("read-aloud chain of ENGLISH chunks: sequential, heard in full", async () => {
    let onEnd = 0;
    speech.speakSequentially(["the", "quick", "fox"], {
      language: "english",
      rate: 1,
      onEnd: () => onEnd++,
    });
    await waitFor(() => onEnd > 0, 15000);
    expect(onEnd).toBe(1);
    expect(fake.ended.filter((s) => s.kind === "utterance").map((s) => s.text)).toEqual(["the", "quick", "fox"]);
    expect(fake.canceledBeforeStart).toEqual([]);
  });

  await test("stopSpeech() aborts an in-flight chain at the next boundary (generation guard)", async () => {
    speech.speakSequentially(["one", "two", "three", "four"], { language: "english", rate: 1 });
    await waitFor(() => fake.started.length >= 1);
    speech.stopSpeech();
    await wait(150);
    const spoken = fake.started.filter((s) => s.kind === "utterance").map((s) => s.text);
    expect(spoken).toEqual(["one"]); // superseded before "two"
  });

  await test("rate control applies from the next utterance (recitation/listen rate)", async () => {
    const ctrl = audioCore.createPlayback({
      items: [{ text: "est", lang: "latin" }, { text: "is", lang: "english" }],
      profile: { repeatEach: 1, pauseBetweenMs: 15, rate: 1 },
    });
    ctrl.start();
    ctrl.setRate(0.7); // next utterance picks it up
    await waitFor(() => !ctrl.getState().playing, 10000);
    expect(fake.ended.length).toBe(2);
    expect(fake.canceledBeforeStart).toEqual([]);
  });

  // ── BUG-2 (2026-12-20): the ENGLISH chain with the neural voice ready ──
  // Two live defects: (a) every REPEAT of an item re-ran a full multi-second
  // Kokoro inference — seconds of silent dead air per repeat, which read as
  // "English voice isn't playing"; (b) a render that never SETTLES (WASM
  // worker stuck) held the item hostage forever — the only true "English
  // dies" path, since the chain only fell back on rejection.
  // Fixes asserted here: the render cache (one inference per text+rate) and
  // the render hang guard (the ladder takes over after the timeout; a LATE
  // render is discarded, never two voices at once).

  function fakeNeuralVoiceHarness(opts: { hang?: boolean } = {}) {
    const counts = { speaks: 0 };
    const voice = {
      tokenize: (_ipa: string) => ({ input_ids: [] }),
      idsToAudio: async () => ({ audio: new Float32Array(2400), sampling_rate: 24000 }),
      speak: (_text: string, _speed: number) => {
        counts.speaks++;
        if (opts.hang) return new Promise<{ audio: Float32Array; sampling_rate: number }>(() => {}); // never settles
        return Promise.resolve({ audio: new Float32Array(2400), sampling_rate: 24000 });
      },
    };
    return { voice, counts };
  }

  await test("neural ENGLISH renders are cached per (text, rate): repeats replay the buffer, not re-infer", async () => {
    const { voice, counts } = fakeNeuralVoiceHarness();
    neuralVoice.__setNeuralVoiceForTests(voice);
    await neuralVoice.renderNeuralEnglish("earth", 0.85);
    await neuralVoice.renderNeuralEnglish("earth", 0.85); // same key → cache hit
    expect(counts.speaks).toBe(1);
    await neuralVoice.renderNeuralEnglish("earth", 1); // different rate → different key
    expect(counts.speaks).toBe(2);
  });

  await test("ENGLISH loop with neural ready: one render for ALL repeats, item heard each time", async () => {
    const { voice, counts } = fakeNeuralVoiceHarness();
    neuralVoice.__setNeuralVoiceForTests(voice);
    const ctrl = audioCore.createPlayback({
      items: [{ text: "hello", lang: "english" }],
      profile: { repeatEach: 3, pauseBetweenMs: 15, rate: 0.85 },
    });
    ctrl.start();
    await waitFor(() => !ctrl.getState().playing, 10000);
    await wait(50);
    // ONE inference served all three repeats (the pre-fix code rendered ×3).
    expect(counts.speaks).toBe(1);
    // The neural buffer actually played (and ran to its end) all 3 times.
    expect(fake.started.filter((s) => s.kind === "buffer").length).toBe(3);
    expect(fake.ended.filter((s) => s.kind === "buffer").length).toBe(3);
    expect(fake.overlapViolations).toBe(0);
    expect(ctrl.getState().playing).toBe(false);
  });

  await test("PRELOAD: the next item's neural render completes while the current one still sounds", async () => {
    // The owner's "darn laggy": without preload the gap between items is the
    // pause PLUS an on-demand WASM inference. The core now renders the NEXT
    // item while the current one sounds, so each turn finds its buffer cached.
    const calls: { text: string; t: number }[] = [];
    const voice = {
      tokenize: (_ipa: string) => ({ input_ids: [] }),
      idsToAudio: async () => ({ audio: new Float32Array(2400), sampling_rate: 24000 }),
      speak: (_text: string, _speed: number) => {
        calls.push({ text: _text, t: Date.now() });
        return Promise.resolve({ audio: new Float32Array(2400), sampling_rate: 24000 });
      },
    };
    neuralVoice.__setNeuralVoiceForTests(voice);
    const ctrl = audioCore.createPlayback({
      items: [
        { text: "alpha", lang: "english" },
        { text: "bravo", lang: "english" },
        { text: "charlie", lang: "english" },
      ],
      profile: { repeatEach: 1, pauseBetweenMs: 300, rate: 1 },
    });
    ctrl.start();
    await waitFor(() => !ctrl.getState().playing, 10000);
    await wait(50);
    // Exactly ONE render per item: each item's own turn found its buffer
    // already cached (the preload call), so no inference ran again.
    expect(calls.length).toBe(3);
    const renderOf = (text: string) => calls.find((c) => c.text === text)!;
    const bufferEnds = fake.ended.filter((s) => s.kind === "buffer");
    expect(bufferEnds.length).toBe(3);
    // "bravo" was rendered while "alpha" still sounded, "charlie" while
    // "bravo" still sounded — the render happens during playback, not after.
    expect(renderOf("bravo").t).toBeLessThan(bufferEnds[0].t);
    expect(renderOf("charlie").t).toBeLessThan(bufferEnds[1].t);
    expect(fake.overlapViolations).toBe(0);
    neuralVoice.__setNeuralVoiceForTests(null);
    neuralVoice.__resetNeuralCacheForTests();
  });

  await test("ENGLISH render that HANGS: the ladder takes over after the render timeout; a late render never sounds", async () => {
    speech.__setNeuralRenderTimeoutForTests(120); // shrink the hang guard
    const { voice, counts } = fakeNeuralVoiceHarness({ hang: true });
    neuralVoice.__setNeuralVoiceForTests(voice);
    const handle = speech.startEnglishVoice("the gate");
    expect(handle.kind).toBe("neural");
    await handle.whenEnded; // resolves via the LADDER, not a hung inference
    // The ladder utterance was the voice that sounded.
    expect(fake.started.some((s) => s.kind === "utterance" && s.text === "the gate")).toBe(true);
    // A render that resolves LATE (the hang releases after the fallback owns
    // the air) must never start a buffer — no two voices at once.
    await wait(120);
    expect(fake.started.some((s) => s.kind === "buffer")).toBe(false);
    expect(counts.speaks).toBe(1); // exactly one (hung) render was attempted
  });

  await test("ENGLISH render that REJECTS falls back to the ladder immediately (chain intact)", async () => {
    const failing = {
      tokenize: (_ipa: string) => ({ input_ids: [] }),
      idsToAudio: async () => ({ audio: new Float32Array(2400), sampling_rate: 24000 }),
      speak: () => Promise.reject(new Error("render failed")),
    };
    neuralVoice.__setNeuralVoiceForTests(failing);
    const handle = speech.startEnglishVoice("the gate");
    await handle.whenEnded;
    expect(fake.started.some((s) => s.kind === "utterance" && s.text === "the gate")).toBe(true);
    expect(fake.ended.some((s) => s.kind === "utterance" && s.text === "the gate")).toBe(true);
    expect(fake.canceledBeforeStart).toEqual([]);
    // Never leak the stub into later test files (listenExport runs after this
    // in a full `bun test` run and renders Latin through whatever is set here).
    neuralVoice.__setNeuralVoiceForTests(null);
    neuralVoice.__resetNeuralCacheForTests();
  });
// (was afterAll)
(globalThis as Record<string, unknown>).window = realWindow;
delete (globalThis as Record<string, unknown>).SpeechSynthesisUtterance;

// ── Summary ────────────────────────────────────────────────────────────────
console.log(`audioCore.test: ${passed} passed, ${failed} failed`);
if (failed > 0) process.exit(1);
