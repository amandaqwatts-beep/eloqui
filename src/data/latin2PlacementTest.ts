import type { MultipleChoiceExercise } from "./latinLessons";
export interface Latin2PlacementQuestion extends MultipleChoiceExercise { level:number }
const q=(level:number,n:number,prompt:string,options:string[],correctIndex:number,explanation?:string):Latin2PlacementQuestion=>({id:`pl2-${level}-${n}`,level,type:"multiple-choice",prompt,options,correctIndex,explanation});

/**
 * Latin 2 (Henle Second Year) placement — Book 2 gets its OWN placement
 * (LEAD ruling, scope design/latin2-placement-audio-scope-2026-12-27.md step 1),
 * NOT Latin 1's test extended to units 15+: the search runs over Book 2's own
 * 16 captured spine sections (Part IV Review Lessons 1–16,
 * LATIN2_EXERCISES_SPINE.sectionIds in LATIN2_STRUCTURE book order).
 *
 * Unit i = spine section i: 1=part4-l01-nouns-sum … 16=part4-l16-adverbs.
 * The adaptive engine (engine/placementSearch) consumes latin2PlacementProbes
 * — one probe per section — and maps the boundary unit back to that section.
 *
 * Same q(unit, n, …) pattern as placementTest.ts (2 questions per unit: 1
 * vocabulary + 1 grammar/forms-usage), distinct id namespace pl2-<unit>-<n>,
 * every item drawn from the CAPTURED SPECS (LATIN2_SECTION_EXERCISES /
 * LATIN2_SECTION_VOCAB in data/latin2.ts — the 1,176 captured items; the
 * explanation cites the captured exercise or vocab line it came from). No
 * invented content; no engine change (the engine reads the probe list).
 *
 * Result persistence lives under the Book-2-ONLY key LATIN2_PLACEMENT_RESULT_KEY
 * — never the Book-1 key verbum-placement-result-latin.
 */

/** Book 2's own placement-result key (scope step 2) — disjoint from Book 1's. */
export const LATIN2_PLACEMENT_RESULT_KEY = "verbum-placement-result-latin2";

export const latin2PlacementQuestions:Latin2PlacementQuestion[] = [
// Unit 1 — part4-l01-nouns-sum (Third-Declension Nouns; Sum)
q(1,1,"timor, timōris means…",["fear","liberty","a fleet","the cross"],0,"timor, timōris — fear (captured L1 vocab, Ex. 2.3, p. 306)."),
q(1,2,"mōns, montis — the genitive plural is…",["montum","montium","montēs","montibus"],1,"montium — i-stem gen. pl. (§61); captured Ex. 1.20 (p. 306)."),
// Unit 2 — part4-l02-adjectives (Review of Adjectives)
q(2,1,"fīrmus, a, um means…",["strong, vigorous","brave, daring","swift","careful, exact"],0,"fīrmus, a, um {strong / vigorous} (captured L2 vocab; Ex. 8.3 'Imperium Rōmānum fīrmum erat')."),
q(2,2,"cupidus, a, um takes the…",["dative","genitive","accusative","ablative"],1,"cupidus + GENITIVE (Ex. 10.1 'glōriae cupidī'); proximus / idōneus take the dative — the L2 usage pair (p. 310)."),
// Unit 3 — part4-l03-indicative-questions (Indicative Active; Direct Questions)
q(3,1,"incolō, incolere, incoluī means…",["flee","inhabit, dwell in","desire","throw"],1,"incolō, incolere, incoluī {inhabit / dwell in} (captured L3 vocab)."),
q(3,2,"capiēbant is…",["3rd pl. future of capiō","3rd pl. perfect of capiō","3rd pl. imperfect of capiō","3rd pl. present of capiō"],2,"capiēbant — imperfect (they were taking); the future is capient (captured Ex. 13.A.3, p. 314)."),
// Unit 4 — part4-l04-pres-subj (Present Subjunctive Active)
q(4,1,"repellō, repellere, reppulī, repulsus means…",["press back, check","beat back, drive back","send back, return","lead back"],1,"repellō {beat back / drive back} (captured L4 vocab); reprimō = press back, remittō = send back."),
q(4,2,"pācet is…",["present subjunctive of pācō","present indicative of pācō","future indicative of pācō","imperfect indicative of pācō"],0,"pācet — present SUBJUNCTIVE (may he pacify); pācat is the indicative (captured Ex. 19.3, p. 321)."),
// Unit 5 — part4-l05-subj-indirect (Subjunctive Active; Indirect Questions; Sequence of Tenses)
q(5,1,"quaerō, quaerere, quaesīvī, quaesītus means…",["know","open, uncover","seek, ask","send back"],2,"quaerō {seek / ask} (captured L5 vocab); sciō = know, aperiō = open."),
q(5,2,"In 'Pīlātus quaesīvit num Christus rēx esset,' esset is…",["present subjunctive (primary sequence)","imperfect subjunctive (historic sequence)","pluperfect subjunctive (historic sequence)","perfect indicative"],1,"esset — imperfect subjunctive: historic quaesīvit → secondary sequence for ongoing past action (captured Ex. 26.A.3, p. 327)."),
// Unit 6 — part4-l06-pronouns (Personal Pronouns)
q(6,1,"The dative of ego (I) is…",["tibī","meī","nōbīs","mihi"],3,"mihi — dative of ego (captured Ex. 32.1, p. 333); meī is the genitive, tibī the dative of tū."),
q(6,2,"suus, a, um means…",["his (own) — of the subject","his — of someone else","your (of more than one person)","our"],0,"suus = reflexive possessive 'his (own), her (own), its (own), their (own)' (captured L6 vocab); ejus is the non-reflexive 'his'."),
// Unit 7 — part4-l07-passive (Indicative Passive)
q(7,1,"relinquō, relinquere, relīquī, relictus means…",["divide","collect, force","leave, leave behind","hurl down"],2,"relinquō {leave / leave behind} (captured L7 vocab); dīvidō = divide, cōgō = collect."),
q(7,2,"dējiciuntur means…",["they are being hurled down","they hurl down","they were being hurled down","they will hurl down"],0,"dējiciuntur — 3rd pl. present indicative PASSIVE (captured Ex. 42.A.1, p. 343); -ntur marks the passive."),
// Unit 8 — part4-l08-hic-is-ille (Hic, Is, Ille)
q(8,1,"ille, illa, illud means…",["this (pl., these)","that (pl., those)","who, which","himself"],1,"ille {that (pl., those)} (captured L8 vocab); hic = this (pl., these)."),
q(8,2,"Which form of is completes 'in ……… itinere' (on this journey)?",["eā","eī","eius","eō"],3,"eō — abl. sg. NEUTER of is agreeing with iter (captured Ex. 47.11, p. 348)."),
// Unit 9 — part4-l09-subj-purpose (Subjunctive Passive; Purpose Clauses)
q(9,1,"interficiō, interficere, interfēcī, interfectus means…",["observe, perceive","receive, take","kill","accomplish, finish"],2,"interficiō {kill} (captured L9 vocab); cōnspiciō = observe, accipiō = receive, cōnficiō = finish."),
q(9,2,"A purpose clause containing a comparative (adjective or adverb) is introduced by…",["ut","nē","cum","quō"],3,"quō + comparative introduces purpose ('that … more easily', captured Ex. 52.3, p. 352; L9 vocab)."),
// Unit 10 — part4-l10-adj-dative (Other Third-Declension Adjectives; Dative Verbs)
q(10,1,"ācer, ācris, ācre means…",["swift","sharp, fierce, eager","careful, exact","daring, bold"],1,"ācer, ācris, ācre {sharp / fierce / eager} (captured L10 vocab); celer = swift, dīligēns = careful, audāx = daring."),
q(10,2,"resistō, resistere, restitī takes the…",["accusative","genitive","dative","ablative"],2,"resistō w. DAT. (captured L10 vocab; Ex. 59.2 'Germānīs restitērunt', p. 357) — like studeō, noceō, praesum."),
// Unit 11 — part4-l11-deponents-cum (Deponents; Cum-Temporal Clauses)
q(11,1,"sequor, sequī, secūtus sum means…",["urge, encourage","follow, pursue","set out, depart","rise, arise"],1,"sequor, sequī, secūtus sum {follow / pursue} (captured L11 vocab); hortor = urge, proficīscor = set out, orior = rise."),
q(11,2,"aggrediēbāmur means…",["they were attacking","we were attacked","we were attacking (the enemy)","you (pl.) were attacking"],2,"deponent: passive FORM, active MEANING — 'we were attacking (the enemy)' (captured Ex. 63.B.8, p. 362)."),
// Unit 12 — part4-l12-comparison-quam (Comparison of Adjectives; Quam)
q(12,1,"quam means…",["under","than","among","nothing"],1,"quam {than} (captured L12 vocab; Ex. 72.1 'brevior est quam illa'); apud = among, sub = under, nihil = nothing."),
q(12,2,"In 'Quid virtūte nōbilius est?' virtūte is…",["dative after the comparative","nominative predicate","ablative of comparison (than virtue)","genitive of comparison"],2,"ABLATIVE OF COMPARISON — the ablative without quam ('nobler than virtue', captured Ex. 73.1, p. 370; Gr. 777–780)."),
// Unit 13 — part4-l13-relative (Relative Clauses)
q(13,1,"proelium committere means…",["to make a plan","to join battle","to march","to hide"],1,"proelium committere {to join battle / to begin battle} (captured L13 vocab); cōnsilium capere = make a plan (L3), iter facere = march (L3), abdō = hide (L6)."),
q(13,2,"A relative pronoun (quī, quae, quod) agrees with its antecedent in…",["gender and number; its case comes from its own clause","gender, number, and case — all from the antecedent","case only","number only"],0,"gender + number from the antecedent, CASE from its own clause (captured Ex. 80/81 parse notes, pp. 375 ff. — quōs acc. pl. masc., object of mīserat)."),
// Unit 14 — part4-l14-irreg-comparison (Irregular Comparison)
q(14,1,"summus, a, um means…",["middle","outermost, farthest","highest","low"],2,"summus, a, um {highest} (captured L14 vocab; Ex. 83.11 'Salūs populi summa lēx est'); medius = middle, extrēmus = outermost."),
q(14,2,"The superlative of malus is…",["mājor","pējor","malissimus","pessimus"],3,"pessimus — irregular superlative of malus (captured Ex. 83.15 'homō pessimus', p. 380); pējor is the comparative."),
// Unit 15 — part4-l15-eo-extent (Eō; Accusative of Extent)
q(15,1,"trānseō, trānsīre, trānsiī, trānsitus means…",["go into, enter upon","go out","go to, approach","go across, cross"],3,"trānseō {go across / cross / pass} (captured L15 vocab); exeō = go out, adeō = go to, ineō = enter upon."),
q(15,2,"In 'Plūrimī mīlitēs quattuor hōrās īvērunt,' quattuor hōrās is…",["ablative of time within which","accusative of extent of time (for four hours)","accusative of place to which","dative of duration"],1,"accusative of EXTENT OF TIME — 'for four hours' (captured Ex. 89.1, p. 386; Gr. 375–376; 761)."),
// Unit 16 — part4-l16-adverbs (Formation and Comparison of Adverbs)
q(16,1,"tūtō means…",["easily","long (of time)","safely","freely"],2,"tūtō — safely (captured Ex. 93.9, p. 390; tūtus, a, um); facile = easily, diū = long, liberē = freely."),
q(16,2,"The adverb formed from brevis is…",["brevē","breviter","brevissimē","brevius"],1,"breviter — 3rd-decl. -is forms its adverb in -iter (captured Ex. 93.2, p. 390; Gr. 103–111)."),
];
export default latin2PlacementQuestions;

// ── Adaptive bisection probes (same pattern as placementTest.ts PLACEMENT_PROBE_INDEX) ──
// Per section: the HARDER of the unit's 2 bank questions — grammar / forms /
// usage over vocabulary — the discriminating item for a binary search over the
// 16 spine sections (⌈log₂ 16⌉ = 4 questions, ≤ 5 with the boundary check).
export const LATIN2_PLACEMENT_PROBE_INDEX: Record<number, 1 | 2> = {
  1: 2, 2: 2, 3: 2, 4: 2, 5: 2, 6: 2, 7: 2, 8: 2,
  9: 2, 10: 2, 11: 2, 12: 2, 13: 2, 14: 2, 15: 2, 16: 2,
};
export const latin2PlacementProbes:Latin2PlacementQuestion[] = Object.keys(LATIN2_PLACEMENT_PROBE_INDEX)
  .map(Number).sort((a,b)=>a-b)
  .map((u) => latin2PlacementQuestions.find((q) => q.id === `pl2-${u}-${LATIN2_PLACEMENT_PROBE_INDEX[u]}`))
  .filter((q): q is Latin2PlacementQuestion => q !== undefined);
