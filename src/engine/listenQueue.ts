/**
 * listenQueue.ts — Engine department: the English/Latin ORDER of a listen
 * queue (owner 12-27/28 toggles; "Owner answers" in
 * design/latin2-placement-audio-scope-2026-12-27.md).
 *
 * Today's Listen queue is built as [Latin, English] pairs per word and the
 * playback core repeats each queue entry N times — block order: Latin×N then
 * English×N. The owner's three controls change ONLY the order entries play
 * in, so they live here as ONE pure expansion both Listen surfaces share:
 *
 *   (1) alternateEnglishLatin — ON interleaves the pair across repeat cycles
 *       (E L E L …), the ear hearing the meaning and the word in alternation;
 *       OFF keeps today's block order.
 *   (2) englishFirst — which language leads each unit, in BOTH modes.
 *   (3) includeEnglish — handled upstream: a unit whose `english` is absent
 *       yields Latin only.
 *
 * Repeats are BAKED into the returned flat queue (each entry sounds exactly
 * once), so the playback core runs with repeatEach: 1 and stays untouched;
 * `cycles[]` carries each entry's 1-based repeat cycle for the screens'
 * "repeat r of N" display, and `unitIndices[]` identifies the source unit of
 * each entry so the intelligent shuffle can promise "the same item never
 * comes twice in a row". The Step-4 .wav exporter reuses this same
 * expansion, so the exported file is the queue exactly as configured.
 *
 * Intelligent shuffle (owner report #9, 12-27; lead interpretation 12-28):
 * `shuffleListenQueue` reorders an expanded queue so no unit ever sounds
 * twice in a row, drawing weighted-random so MISSED units come earlier
 * (weights from the diagnostics history via `listenShuffleWeights`; no
 * history ⇒ uniform). Pure: zero JSX, zero storage, zero window —
 * bun-runnable as-is.
 */

import type { AudioLoopItem } from "~/engine/audioPlayer";
import { normalizeAnswer } from "~/engine/answers";
import type { DiagnosticEvent } from "~/engine/types";

/** ONE listen unit: the Latin headword plus its optional English gloss. */
export interface ListenUnit {
  latin: string;
  english?: string;
}

export interface ListenQueueOrder {
  /** Repeats per unit (Listen's 1/2/3/5×; Sleep's repeatEach). */
  repeatEach: number;
  /** Toggle 1: E L E L across cycles instead of Latin×N then English×N. */
  alternateEnglishLatin?: boolean;
  /** Toggle 2: which language leads each unit — applies to BOTH modes. */
  englishFirst?: boolean;
}

export interface ExpandedListenQueue {
  /** Flat playback order — each entry sounds exactly once. */
  items: AudioLoopItem[];
  /** Per entry: the 1-based repeat cycle it belongs to ("repeat r of N"). */
  cycles: number[];
  /** Per entry: the 0-based index of the unit it was expanded from — the
   *  shuffle's "same item" identity (two entries of one unit are the same
   *  item; two units sharing a spelling are still different items). */
  unitIndices: number[];
}

/**
 * Expand listen units into the flat playback queue the owner's toggles ask
 * for. Deterministic; unit boundaries never mix (unit 2's entries always
 * follow unit 1's last entry).
 */
export function expandListenQueue(
  units: ListenUnit[],
  opts: ListenQueueOrder,
): ExpandedListenQueue {
  const n = Math.max(1, Math.round(opts.repeatEach) || 1);
  const items: AudioLoopItem[] = [];
  const cycles: number[] = [];
  const unitIndices: number[] = [];
  for (const [unitIndex, unit] of units.entries()) {
    const latin: AudioLoopItem = { text: unit.latin, language: "latin" };
    const english: AudioLoopItem | undefined = unit.english
      ? { text: unit.english, language: "english" }
      : undefined;
    if (!english) {
      // Toggle 3 (English OFF): Latin only — N plain repeats, cycles 1..N.
      for (let c = 1; c <= n; c++) {
        items.push(latin);
        cycles.push(c);
        unitIndices.push(unitIndex);
      }
      continue;
    }
    if (opts.alternateEnglishLatin) {
      // Toggle 1 ON: each repeat cycle is one full pair led by toggle 2's
      // language — E L E L … (English first) or L E L E … (Latin first).
      for (let c = 1; c <= n; c++) {
        for (const entry of opts.englishFirst ? [english, latin] : [latin, english]) {
          items.push(entry);
          cycles.push(c);
          unitIndices.push(unitIndex);
        }
      }
    } else {
      // Toggle 1 OFF: today's block order, led by toggle 2's language —
      // L×N then E×N (Latin first) or E×N then L×N (English first).
      const first = opts.englishFirst ? english : latin;
      const second = opts.englishFirst ? latin : english;
      for (const entry of [first, second]) {
        for (let c = 1; c <= n; c++) {
          items.push(entry);
          cycles.push(c);
          unitIndices.push(unitIndex);
        }
      }
    }
  }
  return { items, cycles, unitIndices };
}

// ── Intelligent shuffle (owner report #9, 12-27) ──────────────────────────

export interface ListenShuffleOptions {
  /**
   * Per-unit weight (0-based, parallel to the units that were expanded):
   * HIGHER plays EARLIER. The screens pass `listenShuffleWeights`'s output —
   * misses push a unit's weight up so it is drawn sooner. Absent/invalid
   * entries default to 1 (uniform), so no history ⇒ an even shuffle.
   */
  weights?: readonly number[];
  /**
   * Injectable uniform [0,1) RNG. Default Math.random (a fresh order every
   * play); pass mulberry32(hashString(seed)) for a reproducible order.
   */
  rng?: () => number;
  /**
   * Owner 12-30 (bug-1: "Shuffle + alternate only plays the first language"):
   * when the expanded queue was built with ALTERNATE on, the shuffle must keep
   * the stream's E L E L interlace — it reorders the UNITS, never the
   * languages. Without this the unit reordering lands runs of same-language
   * entries (measured: 8 Latins in a row), which reads as "only the first
   * language plays". When set, a drawn unit is only accepted while its NEXT
   * entry's language differs from the entry just played — unless no such unit
   * remains (English exhausted, Latin-only units) or keeping the interlace
   * would force a unit-adjacency violation (the "never twice in a row"
   * promise stays the harder constraint; see the rescue order below).
   */
  alternateLanguages?: boolean;
}

/**
 * Reorder an expanded queue so the SAME UNIT never sounds twice in a row,
 * drawing units weighted-random (weak items surface earlier) with an
 * injectable RNG. Both output arrays (items + cycles) stay parallel with the
 * input multiset — every entry sounds exactly once, cycles intact — so
 * playback AND the .wav export follow the shuffled order unchanged.
 *
 * "Never twice in a row" is a HARD promise: each weighted draw is accepted
 * only if it leaves the rest of the queue schedulable without adjacency
 * (remaining counts within the interleave caps); when randomness would break
 * the schedule the draw is retried, then the highest-weighted feasible unit
 * is played. Only a queue where adjacency is mathematically unavoidable
 * (one unit holds more than half the entries — e.g. a single unit) ever
 * repeats, in its tail. Within a unit the entries keep their natural
 * Latin/English, cycle order, so a unit's own sequence stays coherent.
 *
 * `alternateLanguages` (owner 12-30) changes the SHUFFLE'S SHAPE instead: the
 * units are permuted weighted-random while each unit's own Latin/English
 * entries stay together in their natural order — every word still speaks both
 * languages back-to-back, and the stream keeps Alternate's exact E L / L E
 * rhythm (unit blocks concatenate into a perfect interlace when every unit
 * has a gloss). The entry-scattering scheduler below cannot keep that rhythm:
 * per-unit pools all open on the leading language, so a strict global
 * interlace is impossible without the same-unit pair adjacency the unshuffled
 * Alternate queue already has. Units without a gloss play as Latin-only
 * blocks and the interlace degrades exactly where the data has no English.
 */
export function shuffleListenQueue(
  expanded: ExpandedListenQueue,
  opts: ListenShuffleOptions = {},
): ExpandedListenQueue {
  const total = expanded.items.length;
  if (total === 0) return { items: [], cycles: [], unitIndices: [] };
  const rng = opts.rng ?? Math.random;
  // Missing identity ⇒ treat the whole queue as ONE unit: the constraint then
  // never fires and the input order is preserved (conservative fallback).
  const unitOf =
    expanded.unitIndices?.length === total
      ? expanded.unitIndices
      : new Array<number>(total).fill(0);

  // Per-unit pools of remaining entries (natural order kept) + weights.
  const pools: { item: AudioLoopItem; cycle: number }[][] = [];
  for (let i = 0; i < total; i++) {
    const u = unitOf[i];
    (pools[u] ??= []).push({ item: expanded.items[i], cycle: expanded.cycles[i] });
  }
  const weightOf = pools.map((_, u) => {
    const w = opts.weights?.[u];
    return typeof w === "number" && Number.isFinite(w) && w > 0 ? w : 1;
  });

  // ── Alternate ON (owner 12-30): a weighted-random UNIT-BLOCK permutation ──
  // Each unit's entries stay together in natural order (word ↔ gloss intact);
  // the blocks are drawn weak-first like the scattered scheduler's units, and
  // a unit never opens twice — each block plays exactly once, so adjacency is
  // impossible by construction.
  if (opts.alternateLanguages) {
    const leftUnits: number[] = [];
    for (let u = 0; u < pools.length; u++) {
      if (pools[u].length > 0) leftUnits.push(u);
    }
    const items: AudioLoopItem[] = [];
    const cycles: number[] = [];
    const unitIndices: number[] = [];
    const notDrawn = new Set(leftUnits);
    while (notDrawn.size > 0) {
      const candidates = [...notDrawn];
      let draw = 0;
      for (const u of candidates) draw += weightOf[u];
      let r = rng() * draw;
      let picked = candidates[candidates.length - 1];
      for (const u of candidates) {
        r -= weightOf[u];
        if (r <= 0) {
          picked = u;
          break;
        }
      }
      notDrawn.delete(picked);
      for (const e of pools[picked]) {
        items.push(e.item);
        cycles.push(e.cycle);
        unitIndices.push(picked);
      }
    }
    return { items, cycles, unitIndices };
  }

  const remaining = pools.map((p) => p.length);

  /** True if playing `u` next leaves the rest schedulable with no adjacency:
   *  after this slot, `left - 1` slots remain where u may not open (it just
   *  played) and every other unit interleaves freely. */
  const keepsSchedule = (u: number, left: number): boolean => {
    if (remaining[u] - 1 > Math.floor((left - 1) / 2)) return false;
    const otherCap = Math.ceil((left - 1) / 2);
    for (let v = 0; v < remaining.length; v++) {
      if (v !== u && remaining[v] > otherCap) return false;
    }
    return true;
  };

  const items: AudioLoopItem[] = [];
  const cycles: number[] = [];
  const unitIndices: number[] = [];
  let last = -1;
  for (let pos = 0; pos < total; pos++) {
    const left = total - pos;
    // Candidates: units with entries left, excluding the unit just played;
    // adjacency-unavoidable fallback (one unit holds everything) allows it.
    let candidates: number[] = [];
    for (let u = 0; u < pools.length; u++) {
      if (remaining[u] > 0 && u !== last) candidates.push(u);
    }
    if (candidates.length === 0) {
      for (let u = 0; u < pools.length; u++) {
        if (remaining[u] > 0) candidates.push(u);
      }
    }
    // Weighted draw among candidates, accepted only if the schedule survives;
    // a few retries, then the highest-weighted feasible candidate, and only
    // when NO pick keeps the schedule (unavoidable tail) do we play the draw.
    let picked = candidates[candidates.length - 1];
    for (let attempt = 0; attempt < 6; attempt++) {
      let draw = 0;
      for (const u of candidates) draw += weightOf[u];
      let r = rng() * draw;
      let drew = candidates[candidates.length - 1];
      for (const u of candidates) {
        r -= weightOf[u];
        if (r <= 0) {
          drew = u;
          break;
        }
      }
      picked = drew;
      if (keepsSchedule(drew, left)) break;
      if (attempt === 5) {
        // Deterministic rescue: best-weighted feasible candidate; if none is
        // feasible the adjacency was already unavoidable — play the draw.
        let best: number | undefined;
        for (const u of candidates) {
          if (keepsSchedule(u, left) && (best === undefined || weightOf[u] > weightOf[best])) best = u;
        }
        picked = best ?? drew;
      }
    }
    const entry = pools[picked][pools[picked].length - remaining[picked]];
    items.push(entry.item);
    cycles.push(entry.cycle);
    unitIndices.push(picked);
    remaining[picked]--;
    last = picked;
  }
  return { items, cycles, unitIndices };
}

/**
 * Per-unit shuffle weights from the diagnostics history (the ONLY persisted
 * per-item answer record): each unit's weight is 1 + its stored wrong-answer
 * count (capped), keyed by the diagnostics concept convention
 * `vocab:<normalized lemma>` — the same normalization the engine records
 * under. Units with no history weigh 1 ⇒ uniform random. Pure — the caller
 * owns loading events (storage) and owns the window they cover.
 */
const SHUFFLE_MISS_WEIGHT_CAP = 4;

export function listenShuffleWeights(
  events: readonly DiagnosticEvent[],
  units: readonly ListenUnit[],
): number[] {
  const misses = new Map<string, number>();
  for (const e of events) {
    if (!e.ok && e.conceptId.startsWith("vocab:")) {
      misses.set(e.conceptId, (misses.get(e.conceptId) ?? 0) + 1);
    }
  }
  return units.map((unit) => {
    const wrong = misses.get(`vocab:${normalizeAnswer(unit.latin)}`) ?? 0;
    return 1 + Math.min(wrong, SHUFFLE_MISS_WEIGHT_CAP);
  });
}
