/**
 * semantics-census.ts — Smartening tranche 1 step 0 (scoping
 * design/smartening-tranche1-scoping-2026-12-21.md §a): the pool census.
 *
 * Walks the whole latinLessons vocabulary pool, dedupes by
 * normalizeAnswer(latin) (the learnedUniverse identity), and splits distinct
 * keys by entry shape: single-lemma nouns, inflected verb forms, comma-triple
 * adjectives, idiom/construction entries, and the residue. Prints per-bucket
 * counts, the verb-form list (latin + gloss — the form→lemma seed), and — once
 * src/data/latinSemantics.ts exists — how many keys each ported SEM table
 * covers (the capture-pass worklist).
 *
 * Run with: bun scripts/semantics-census.ts
 */
import latinLessons from "~/data/latinLessons";
import { normalizeAnswer } from "~/engine/answers";
import { SEM_N, SEM_V, SEM_A, FORM_LEMMA } from "~/data/latinSemantics";

const seen = new Map<string, { latin: string; english: string; gender?: string; type?: string; lesson: number }>();
for (const lesson of latinLessons) {
  for (const item of lesson.vocabulary ?? []) {
    const key = normalizeAnswer(item.latin);
    if (!key || seen.has(key)) continue;
    seen.set(key, { latin: item.latin, english: item.english, gender: item.gender, type: item.type, lesson: lesson.id });
  }
}

const isVerbGloss = (en: string) => /^(he|she|it|is|are|they)\b/i.test(en);
const nouns: string[] = [];
const verbs: string[] = [];
const adjectives: string[] = [];
const other: string[] = [];
for (const [key, e] of seen) {
  if (/[\s,]/.test(e.latin.trim())) {
    adjectives.push(key); // comma-triples and multi-word entries
    continue;
  }
  if (isVerbGloss(e.english)) {
    verbs.push(key);
    continue;
  }
  if (e.gender || /^\d(st|nd|rd|th) decl/.test(e.type ?? "")) {
    nouns.push(key);
    continue;
  }
  other.push(key);
}

console.log(`pool: ${seen.size} distinct keys (normalizeAnswer) across ${latinLessons.length} lessons`);
console.log(`nouns (gender/declension type): ${nouns.length}`);
console.log(`verbs (gloss he/she/it/they…): ${verbs.length}`);
console.log(`comma-triples / multi-word entries: ${adjectives.length}`);
console.log(`other (no gender/type, non-verb gloss): ${other.length}`);

const matchedN = nouns.filter((k) => SEM_N[k]);
const matchedV = verbs.filter((k) => SEM_V[k] || FORM_LEMMA[k]);
const matchedA = adjectives.filter((k) => SEM_A[k]);
console.log(`SEM_N coverage: ${matchedN.length}/${nouns.length} nouns`);
console.log(`SEM_V coverage (direct or via FORM_LEMMA): ${matchedV.length}/${verbs.length} verbs`);
console.log(`SEM_A coverage: ${matchedA.length}/${adjectives.length}`);

const unmatchedN = nouns.filter((k) => !SEM_N[k]);
const unmatchedV = verbs.filter((k) => !SEM_V[k] && !FORM_LEMMA[k]);
const unmatchedA = adjectives.filter((k) => !SEM_A[k]);
console.log(`\n-- nouns not in SEM_N (${unmatchedN.length}) --`);
console.log(unmatchedN.map((k) => `${k} = ${seen.get(k)!.english}`).join("\n"));
console.log(`\n-- verbs not in SEM_V/FORM_LEMMA (${unmatchedV.length}) --`);
console.log(unmatchedV.map((k) => `${k} = ${seen.get(k)!.english}`).join("\n"));
console.log(`\n-- comma-triples/multi-word not in SEM_A (${unmatchedA.length}) --`);
console.log(unmatchedA.map((k) => `${k} = ${seen.get(k)!.english}`).join("\n"));
console.log(`\n-- other (${other.length}) --`);
console.log(other.map((k) => `${k} = ${seen.get(k)!.english} [${seen.get(k)!.type ?? ""}]`).join("\n"));
console.log(`\n-- verb forms (gloss) — FORM_LEMMA review --`);
console.log(verbs.map((k) => `${k} = ${seen.get(k)!.english}`).join("\n"));
