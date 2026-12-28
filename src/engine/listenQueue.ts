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
 * "repeat r of N" display. The Step-4 .wav exporter reuses this same
 * expansion, so the exported file is the queue exactly as configured.
 *
 * Pure: zero JSX, zero storage, zero window — bun-runnable as-is.
 */

import type { AudioLoopItem } from "~/engine/audioPlayer";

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
  for (const unit of units) {
    const latin: AudioLoopItem = { text: unit.latin, language: "latin" };
    const english: AudioLoopItem | undefined = unit.english
      ? { text: unit.english, language: "english" }
      : undefined;
    if (!english) {
      // Toggle 3 (English OFF): Latin only — N plain repeats, cycles 1..N.
      for (let c = 1; c <= n; c++) {
        items.push(latin);
        cycles.push(c);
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
        }
      }
    }
  }
  return { items, cycles };
}
