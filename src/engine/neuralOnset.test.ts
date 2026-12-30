/**
 * neuralOnset.test.ts — the NEURAL RENDER ONSET GUARD (owner bug 2026-12-24,
 * sleep-audio defect A: "has an extra syllable at the beginning now (r-earth,
 * rgate, rMaria)" — terra, porta, Maria).
 *
 * What is pinned here (pure TypeScript — no browser, no model):
 * 1. THE HANDED STRING: the exact phoneme string the sleep-audio path hands
 *    the neural voice for the three reported words (latinTextToKokoroIpa) —
 *    the 2026-12-27 live-model verification found the defect lives in the
 *    MODEL's rendering of these strings (word-initial voiceless stop rendered
 *    with a spurious VOICED lead, ~100–200 ms before the release burst), not
 *    in the mapping — so the string is regression-pinned, and the fix corrects
 *    the RENDER (PR #162's vowel-anchored ˈ stays exactly as it is).
 * 2. THE PLAN GUARD: which words are guarded (voiceless-onset plans) and which
 *    are never touched (vowel/nasal/voiced onsets).
 * 3. THE TRIM: synthetic-waveform tests — a voiced lead before the first burst
 *    on a voiceless-onset plan is cut (closure kept when the model rendered
 *    one); clean onsets, voiced onsets, sub-threshold leads and burst-less
 *    renders are left untouched; and the wiring through renderNeuralLatin.
 *
 * Run with: bun src/engine/neuralOnset.test.ts
 */
//
// Self-contained (no bun:test import) so `tsc --noEmit` stays at its
// 7-error baseline — same pattern as neuralPhonemes.test.ts.
export {}; // module marker — top-level await requires it

import { latinTextToKokoroIpa } from "~/engine/neuralPhonemes";
import {
  englishVoicelessOnset,
  hasParsableLatin,
  plannedVoicelessOnset,
  trimNeuralEdgeSilence,
  trimSpuriousVoicedOnset,
} from "~/engine/neuralOnset";
import {
  __resetNeuralCacheForTests,
  __resetNeuralFailureStateForTests,
  __setNeuralVoiceForTests,
  getNeuralVoiceState,
  isNeuralVoiceReady,
  renderNeuralEnglish,
  renderNeuralLatin,
} from "~/engine/neuralVoice";

let passed = 0;
let failed = 0;
async function test(name: string, fn: () => void | Promise<void>) {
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
function expect(actual: unknown) {
  const fail = (kind: string, expected: unknown) =>
    new Error(`${kind}: expected ${JSON.stringify(expected)}, got ${JSON.stringify(actual)}`);
  return {
    toBe: (expected: unknown) => {
      if (actual !== expected) throw fail("toBe", expected);
    },
    toBeTruthy: () => {
      if (!actual) throw fail("toBeTruthy", true);
    },
  };
}

const SR = 24_000;

/** One 5 ms frame of sine (voiced), noise (burst) or zeros (silence). */
function frames(spec: Array<{ kind: "voiced" | "burst" | "silence"; ms: number }>): Float32Array {
  const out: number[] = [];
  for (const { kind, ms } of spec) {
    const n = Math.round((SR * ms) / 1000);
    for (let i = 0; i < n; i++) {
      if (kind === "silence") out.push(0);
      else if (kind === "burst") out.push((Math.random() * 2 - 1) * 0.3);
      else out.push(0.2 * Math.sin((2 * Math.PI * 120 * i) / SR));
    }
  }
  return Float32Array.from(out);
}

// ── 1. The handed strings (defect A data path, pinned) ────────────────

await test("sleep-audio hands terra/porta/Maria exactly these phoneme strings", () => {
  // The vowel-anchored stress of PR #162 is unchanged; these strings are
  // verified in the live model to be in-distribution for the STRESS MARK —
  // the 12-24 defect is the model's VOICED lead on the word-initial stop.
  expect(latinTextToKokoroIpa("terra", "ecclesiastical")).toBe("tˈɛɹɹa");
  expect(latinTextToKokoroIpa("porta", "ecclesiastical")).toBe("pˈɔɹta");
  expect(latinTextToKokoroIpa("Maria", "ecclesiastical")).toBe("mˈaɹia");
  // Same strings in the other mode (the words plan identically).
  expect(latinTextToKokoroIpa("terra", "classical")).toBe("tˈɛɹɹa");
  expect(latinTextToKokoroIpa("porta", "classical")).toBe("pˈɔɹta");
});

// ── 2. The plan guard ─────────────────────────────────────────────────

await test("guard: voiceless-onset words are guarded, voiced onsets are not", () => {
  expect(plannedVoicelessOnset("terra", "ecclesiastical")).toBeTruthy(); // t
  expect(plannedVoicelessOnset("porta", "ecclesiastical")).toBeTruthy(); // p
  expect(plannedVoicelessOnset("pāter", "ecclesiastical")).toBeTruthy(); // p
  expect(plannedVoicelessOnset("cāra", "ecclesiastical")).toBeTruthy(); // k
  expect(plannedVoicelessOnset("silva", "ecclesiastical")).toBeTruthy(); // s
  expect(plannedVoicelessOnset("Maria", "ecclesiastical")).toBe(false); // m — nasal
  expect(plannedVoicelessOnset("amāre", "ecclesiastical")).toBe(false); // vowel
  expect(plannedVoicelessOnset("habet", "ecclesiastical")).toBe(false); // the silent Latin h is dropped — vowel onset
  expect(plannedVoicelessOnset("Iesus", "ecclesiastical")).toBe(false); // j glide
  expect(plannedVoicelessOnset("dare", "ecclesiastical")).toBe(false); // d — voiced
});

// ── 3. The trim on synthetic waveforms ───────────────────────────────

await test("trim: voiced lead before the burst is cut, closure kept", () => {
  // Model renders: 180 ms voiced lead + 50 ms silent closure + burst + vowel.
  const dirty = frames([
    { kind: "voiced", ms: 180 },
    { kind: "silence", ms: 50 },
    { kind: "burst", ms: 10 },
    { kind: "voiced", ms: 200 },
  ]);
  const r = trimSpuriousVoicedOnset(dirty, SR, true);
  if (r.trimmedMs <= 0) throw new Error("expected a trim");
  // The cut lands on the closure: ~180 ms of lead removed (± a frame), the
  // silent closure is the new start.
  if (r.trimmedMs < 170 || r.trimmedMs > 190) throw new Error(`trimmedMs ${r.trimmedMs}, expected ~180`);
  if (r.samples.length !== dirty.length - Math.round((SR * r.trimmedMs) / 1000)) {
    throw new Error("trimmed length mismatch");
  }
  const head = r.samples.slice(0, Math.round((SR * 40) / 1000));
  if (head.some((s) => Math.abs(s) > 1e-6)) throw new Error("closure (silence) should open the trimmed audio");
});

await test("trim: lead flowing straight into the burst is cut at the burst", () => {
  // porta's verified shape: voiced lead with NO silent closure.
  const dirty = frames([
    { kind: "voiced", ms: 180 },
    { kind: "burst", ms: 10 },
    { kind: "voiced", ms: 200 },
  ]);
  const r = trimSpuriousVoicedOnset(dirty, SR, true);
  if (r.trimmedMs < 170 || r.trimmedMs > 190) throw new Error(`trimmedMs ${r.trimmedMs}, expected ~180`);
  // Trimmed audio opens on the burst (noise), not on voiced sound.
  const head = r.samples.slice(0, Math.round((SR * 8) / 1000));
  const zc = head.reduce((acc, s, i) => acc + (i > 0 && s >= 0 !== head[i - 1] >= 0 ? 1 : 0), 0);
  if (zc < 2) throw new Error("expected a noise burst at the trim point");
});

await test("trim: clean voiceless onset is untouched (same buffer)", () => {
  const clean = frames([
    { kind: "silence", ms: 50 },
    { kind: "burst", ms: 10 },
    { kind: "voiced", ms: 200 },
  ]);
  const r = trimSpuriousVoicedOnset(clean, SR, true);
  expect(r.trimmedMs).toBe(0);
  expect(r.samples).toBe(clean); // same reference — nothing was copied or cut
});

await test("trim: voiced-onset plans are never touched even when voiced-first", () => {
  // Maria legitimately opens with the nasal m (voiced): guard off.
  const voicedOnset = frames([
    { kind: "voiced", ms: 180 },
    { kind: "voiced", ms: 200 },
  ]);
  const r = trimSpuriousVoicedOnset(voicedOnset, SR, false);
  expect(r.trimmedMs).toBe(0);
  expect(r.samples).toBe(voicedOnset);
});

await test("trim: sub-threshold lead (pre-voicing) is left alone", () => {
  const tiny = frames([
    { kind: "voiced", ms: 10 },
    { kind: "burst", ms: 10 },
    { kind: "voiced", ms: 200 },
  ]);
  const r = trimSpuriousVoicedOnset(tiny, SR, true);
  expect(r.trimmedMs).toBe(0);
  expect(r.samples).toBe(tiny);
});

await test("trim: no burst inside the search window — fail-safe, untouched", () => {
  const leadOnly = frames([
    { kind: "voiced", ms: 180 },
    { kind: "voiced", ms: 300 },
  ]);
  const r = trimSpuriousVoicedOnset(leadOnly, SR, true);
  expect(r.trimmedMs).toBe(0);
  expect(r.samples).toBe(leadOnly);
});

// ── 4. The wiring through renderNeuralLatin ──────────────────────────

const DIRTY = frames([
  { kind: "voiced", ms: 180 },
  { kind: "burst", ms: 10 },
  { kind: "voiced", ms: 200 },
]);

const fakeVoice = {
  tokenize: () => ({ input_ids: [1, 2, 3] }),
  idsToAudio: async () => ({ audio: DIRTY, sampling_rate: SR }),
  speak: async () => ({ audio: DIRTY, sampling_rate: SR }),
};

await test("renderNeuralLatin trims the voiced lead for porta (guarded plan)", async () => {
  __setNeuralVoiceForTests(fakeVoice as never);
  __resetNeuralCacheForTests();
  const audio = await renderNeuralLatin("porta", "ecclesiastical");
  if (audio.samples.length >= DIRTY.length) throw new Error("expected the lead to be trimmed");
  expect(audio.samples.length).toBe(DIRTY.length - Math.round((SR * 180) / 1000));
});

await test("renderNeuralLatin leaves Maria alone (voiced-onset plan)", async () => {
  __setNeuralVoiceForTests(fakeVoice as never);
  __resetNeuralCacheForTests();
  const audio = await renderNeuralLatin("Maria", "ecclesiastical");
  expect(audio.samples.length).toBe(DIRTY.length); // untouched
});

// ── 5. The ENGLISH onset guard (owner bug 2026-12-28, report D) ──────

await test("englishVoicelessOnset: voiceless spellings are guarded", () => {
  expect(englishVoicelessOnset("team")).toBeTruthy(); // t
  expect(englishVoicelessOnset("queen")).toBeTruthy(); // q(u) = /kw/
  expect(englishVoicelessOnset("country")).toBeTruthy(); // c = /k/
  expect(englishVoicelessOnset("peace")).toBeTruthy(); // p
  expect(englishVoicelessOnset("fortune")).toBeTruthy(); // f
  expect(englishVoicelessOnset("sea")).toBeTruthy(); // s
  expect(englishVoicelessOnset("house")).toBeTruthy(); // h
  expect(englishVoicelessOnset("king")).toBeTruthy(); // k
  expect(englishVoicelessOnset("chart")).toBeTruthy(); // ch = /tʃ/
  expect(englishVoicelessOnset("sheep")).toBeTruthy(); // sh = /ʃ/
  expect(englishVoicelessOnset("phrase")).toBeTruthy(); // ph = /f/
  expect(englishVoicelessOnset("city")).toBeTruthy(); // c = /s/
});

await test("englishVoicelessOnset: voiced openings are never guarded", () => {
  expect(englishVoicelessOnset("land")).toBe(false); // l
  expect(englishVoicelessOnset("war")).toBe(false); // w
  expect(englishVoicelessOnset("letter")).toBe(false); // l
  expect(englishVoicelessOnset("water")).toBe(false); // w
  expect(englishVoicelessOnset("door")).toBe(false); // d
  expect(englishVoicelessOnset("grass")).toBe(false); // g
  expect(englishVoicelessOnset("bear")).toBe(false); // b
  expect(englishVoicelessOnset("the")).toBe(false); // ð
  expect(englishVoicelessOnset("this, that")).toBe(false); // ð
  expect(englishVoicelessOnset("they")).toBe(false); // ð
  expect(englishVoicelessOnset("knee")).toBe(false); // kn- → /n/
  expect(englishVoicelessOnset("write")).toBe(false); // wr- → /r/
  expect(englishVoicelessOnset("gnome")).toBe(false); // gn- → /n/
  expect(englishVoicelessOnset("when")).toBe(false); // wh- → /w/
  expect(englishVoicelessOnset("ghost")).toBe(false); // gh- → /g/
});

await test("englishVoicelessOnset: only the FIRST word decides; junk is safe", () => {
  expect(englishVoicelessOnset("land, country")).toBe(false); // first word "land" is voiced
  expect(englishVoicelessOnset("queen of the sea")).toBeTruthy(); // first word "queen"
  expect(englishVoicelessOnset("")).toBe(false);
  expect(englishVoicelessOnset("— , ;")).toBe(false);
});

await test("renderNeuralEnglish trims the spurious lead on a voiceless English start", async () => {
  __setNeuralVoiceForTests(fakeVoice as never);
  __resetNeuralCacheForTests();
  const audio = await renderNeuralEnglish("team"); // t — guarded
  expect(audio.samples.length).toBe(DIRTY.length - Math.round((SR * 180) / 1000));
});

await test("renderNeuralEnglish leaves voiced English openings alone", async () => {
  __setNeuralVoiceForTests(fakeVoice as never);
  __resetNeuralCacheForTests();
  const audio = await renderNeuralEnglish("land, country"); // l — never guarded
  expect(audio.samples.length).toBe(DIRTY.length); // untouched
});

// ── 6. Render reliability (owner 12-28, reports A/D) ─────────────────
// One inference per key even when two renders race (the playback core's
// preload can fire while a real render is in flight):
await test("concurrent renders of the same key share ONE compute", async () => {
  let calls = 0;
  const counting = {
    tokenize: () => ({ input_ids: [1] }),
    idsToAudio: async () => {
      calls++;
      await new Promise((r) => setTimeout(r, 20));
      return { audio: DIRTY, sampling_rate: SR };
    },
    speak: async () => {
      calls++;
      await new Promise((r) => setTimeout(r, 20));
      return { audio: DIRTY, sampling_rate: SR };
    },
  };
  __setNeuralVoiceForTests(counting as never);
  __resetNeuralCacheForTests();
  const [a, b] = await Promise.all([
    renderNeuralEnglish("porta town"),
    renderNeuralEnglish("porta town"),
  ]);
  expect(calls).toBe(1);
  expect(a.samples.length).toBe(b.samples.length);
});

// A WASM worker that dies transiently must not poison the session: after
// NEURAL_REARM_AFTER_FAILURES consecutive render failures the model is
// re-armed (state "idle") so the next voice use reloads it — the fallback
// voices cover the items meanwhile instead of the failure being permanent.
await test("three consecutive render failures re-arm the model for a reload", async () => {
  const broken = {
    tokenize: () => ({ input_ids: [1] }),
    idsToAudio: async () => {
      throw new Error("worker died");
    },
    speak: async () => {
      throw new Error("worker died");
    },
  };
  __setNeuralVoiceForTests(broken as never);
  __resetNeuralCacheForTests();
  __resetNeuralFailureStateForTests();
  for (let i = 0; i < 3; i++) {
    let failed = false;
    await renderNeuralEnglish("team").catch(() => {
      failed = true;
    });
    if (!failed) throw new Error("expected the render to fail");
  }
  expect(getNeuralVoiceState()).toBe("idle"); // re-armed — the next use reloads
  expect(isNeuralVoiceReady()).toBe(false);
  __setNeuralVoiceForTests(null); // leave the module clean
  __resetNeuralFailureStateForTests();
});

// ── 7. EDGE-SILENCE TRIM (owner 12-28, reports A/B) ──────────────────

await test("edge trim: the model's dead head/tail air is removed", () => {
  // 300 ms leading silence + 200 ms word + 400 ms trailing silence.
  const padded = frames([
    { kind: "silence", ms: 300 },
    { kind: "voiced", ms: 200 },
    { kind: "silence", ms: 400 },
  ]);
  const r = trimNeuralEdgeSilence(padded, SR);
  // Head keeps 15 ms floor (300−15=285 removed); tail keeps 40 ms (360 removed).
  expect(r.trimmedHeadMs).toBe(285);
  expect(r.trimmedTailMs).toBe(360);
  if (r.samples.length !== padded.length - Math.round((SR * 645) / 1000)) {
    throw new Error(`trimmed length ${r.samples.length}`);
  }
});

await test("edge trim: clean edges are untouched (same reference)", () => {
  const clean = frames([{ kind: "voiced", ms: 200 }]);
  const r = trimNeuralEdgeSilence(clean, SR);
  expect(r.trimmedHeadMs).toBe(0);
  expect(r.trimmedTailMs).toBe(0);
  expect(r.samples).toBe(clean);
});

await test("edge trim: all-silence render is fail-safe, untouched", () => {
  const silence = frames([{ kind: "silence", ms: 500 }]);
  const r = trimNeuralEdgeSilence(silence, SR);
  expect(r.samples).toBe(silence);
  expect(r.trimmedHeadMs).toBe(0);
  expect(r.trimmedTailMs).toBe(0);
});

await test("edge trim: over-cap dead air is left (never eats the render)", () => {
  const mostlyDead = frames([
    { kind: "silence", ms: 2_000 },
    { kind: "voiced", ms: 100 },
  ]);
  const r = trimNeuralEdgeSilence(mostlyDead, SR);
  // Cap: at most 1200 ms removed from the head (1985 kept −15 ms floor logic:
  // first sound at frame 400 → headFrames capped at 240 → 1200 ms removed).
  expect(r.trimmedHeadMs).toBe(1_200);
  expect(r.samples.length).toBe(mostlyDead.length - Math.round((SR * 1_200) / 1000));
});

await test("renderNeuralLatin trims edge silence then the onset lead", async () => {
  // [200 ms silence][180 ms voiced lead][burst][200 ms voiced]: edge trim
  // removes the 185 ms head (15 ms floor kept), then the onset guard cuts the
  // 180 ms lead AND the kept 15 ms silence (cut lands on the burst) — net
  // 380 ms gone, the audio opens on the burst.
  const paddedDirty = frames([
    { kind: "silence", ms: 200 },
    { kind: "voiced", ms: 180 },
    { kind: "burst", ms: 10 },
    { kind: "voiced", ms: 200 },
  ]);
  __setNeuralVoiceForTests({
    tokenize: () => ({ input_ids: [1] }),
    idsToAudio: async () => ({ audio: paddedDirty, sampling_rate: SR }),
    speak: async () => ({ audio: paddedDirty, sampling_rate: SR }),
  } as never);
  __resetNeuralCacheForTests();
  const audio = await renderNeuralLatin("porta", "ecclesiastical");
  expect(audio.samples.length).toBe(paddedDirty.length - Math.round((SR * 380) / 1000));
  __setNeuralVoiceForTests(null);
  __resetNeuralCacheForTests();
});

// ── 8. NOT-PARSABLE-LATIN GUARD (owner 12-28, report A) ──────────────

await test("hasParsableLatin: real Latin and pseudo-Latin chart labels parse", () => {
  expect(hasParsableLatin("terra maris", "ecclesiastical")).toBeTruthy();
  expect(hasParsableLatin("pā, ōrum", "ecclesiastical")).toBeTruthy();
  // English labels DO parse as pseudo-Latin — they stay on the Latin stage.
  expect(hasParsableLatin("Nominative, Genitive", "ecclesiastical")).toBeTruthy();
});

await test("hasParsableLatin: unparsable text is flagged for the English stage", () => {
  expect(hasParsableLatin("1, 2, 3", "ecclesiastical")).toBe(false);
  expect(hasParsableLatin("", "ecclesiastical")).toBe(false);
  expect(hasParsableLatin("— … ;", "ecclesiastical")).toBe(false);
});

__setNeuralVoiceForTests(null); // leave the module clean for other suites

console.log(`\n${passed} passed, ${failed} failed`);
if (failed > 0) process.exit(1);
