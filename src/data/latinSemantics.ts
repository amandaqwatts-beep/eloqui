/**
 * latinSemantics.ts — Data department: the ported semantic tables from the
 * owner's LIVING "Latin Drill Builder.html" (~lines 2472–2650), re-keyed to
 * the app's word identity `normalizeAnswer(latin)` (macron-stripped lowercase —
 * the same identity as learnedUniverse and the HTML's own `lemKey`).
 *
 * Smartening tranche 1 (scoping design/smartening-tranche1-scoping-2026-12-21.md §a):
 * these tables are what stops the free translation generator pairing words
 * that make no sense together ("the war is the water"). They describe what
 * words MEAN at the level a sentence needs:
 *
 *   - SEM_N — per noun, its fine kind (person/group/place/feature/settlement/
 *     structure/object/event/time/abstract/mass/measure). Coarse kinds
 *     (person/place/thing) collapse several fine kinds each.
 *   - SEM_V — per verb lemma, who can do it (subject kinds) and what it can
 *     act on (object kinds). Blank subject code = person; X = nothing
 *     sensible. Multi-word idioms are keyed whole.
 *   - SEM_A — per adjective, the noun kinds it can describe (unlisted = anything).
 *   - OBJ_LEM / IO_LEM — narrow-object and dative-person restrictions for a
 *     handful of verbs (lemma → the only lemmas that may fill the slot).
 *   - PREP_FIT — per preposition and case, the noun kinds it may take.
 *
 * The HTML tables are the SEED. Pool words absent from them are UNCATALOGUED:
 * every lookup returns null/undefined and callers keep today's behaviour
 * (no constraint). Ported tables are deterministic code, never LLM-at-runtime.
 */

import { normalizeAnswer } from "~/engine/answers";

// ── Fine/coarse kinds (HTML FINE/COARSE, verbatim) ───────────────────────

export type FineKind =
  | "none"
  | "person"
  | "group"
  | "place"
  | "feature"
  | "settlement"
  | "structure"
  | "object"
  | "event"
  | "time"
  | "abstract"
  | "mass"
  | "measure"
  // Tag-only member: the HTML's older "(thing)" tags and expandC keep
  // "thing" inside kind LISTS (it never names a noun's own kind).
  | "thing";

export type CoarseKind = "person" | "place" | "thing" | "none";

/** Fine → coarse (HTML COARSE): person/group → person; place/feature/
 *  settlement/structure → place; the rest → thing. */
export function coarseKind(kind: FineKind): CoarseKind {
  switch (kind) {
    case "person":
    case "group":
      return "person";
    case "place":
    case "feature":
    case "settlement":
    case "structure":
      return "place";
    case "none":
      return "none";
    default:
      return "thing";
  }
}

/** Kind-code letter(s) → fine kinds (HTML CODE/decode). */
const CODE: Record<string, FineKind[]> = {
  X: ["none"],
  F: ["feature"],
  P: ["person"],
  G: ["group"],
  L: ["place"],
  C: ["settlement"],
  S: ["structure"],
  O: ["object"],
  E: ["event"],
  T: ["time"],
  A: ["abstract"],
  M: ["mass"],
  U: ["measure"],
  p: ["person", "group"],
  l: ["place", "feature", "settlement", "structure"],
  c: ["settlement", "structure"],
};

function decode(s: string): FineKind[] {
  return [...(s || "")].flatMap((c) => CODE[c] ?? []);
}

// ── SEM_N — the Henle nouns, by fine kind (HTML SEM_N_TXT, verbatim) ─────

const SEM_N_TXT: Record<string, string> = {
  P: "consul socius majores nauta maria amicus christianus christus deus dominus filius gallus legatus nuntius puer romanus servus tribunus vir caesar centurio custos dux eques frater homo imperator mater miles obses pater princeps rex hostis di jesus nemo",
  G: "cohors praesidium copiae populus auxilia civitas legio gens agmen equitatus exercitus senatus acies",
  L: "gallia italia provincia silva terra via ager locus regnum fines",
  F: "angustiae collis mons flumen",
  C: "roma oppidum castra hiberna urbs portus",
  S: "fossa porta murus vallum pons",
  O: "crux pilum gladius signum telum arma impedimenta litterae praemium classis",
  E: "bellum proelium impetus concilium",
  T: "hora dies tempus annus nox",
  A: "auctoritas libertas timor dolor causa peccatum vis vires caritas amicitia fortuna gloria gratia injuria inopia memoria gratiae auxilium consilium imperium periculum lex labor pax salus veritas virtus fides spes metus lux clamor oratio mors adventus vox mundus caelum vulnus fuga caedes victoria",
  M: "copia frumentum",
  U: "pes passus milia vita numerus pars nomen res ratio spiritus natura ordo ventus corpus iter",
};

/** Noun lemma (normalizeAnswer form) → fine kinds. */
export const SEM_N: Record<string, FineKind[]> = {};
for (const [code, words] of Object.entries(SEM_N_TXT)) {
  for (const w of words.split(" ")) SEM_N[w] = CODE[code];
}

// ── SEM_V — verb frames: who does it / what it acts on (HTML SEM_V_TXT) ──
// Codes: P person, G group, p either; L region, F river/hill, C town/camp,
// S structure, l any place, c town or structure; O object, E event, T time,
// A abstract, M mass, U kept out of sentences, X nothing. Blank subject = P.

const SEM_V_TXT =
  "paco p/Ll|incolo p/L|capio p/cOPGM|facio /S|jacio p/O|reduco p/p|rejicio p/pO|remitto /pO|repello p/p|reprimo /pA|rogo /P|scio /AE|quaero /PlOA|aperio /SO|recipio /LCSOp|dedo /pC|abdo /O|dejicio p/OP|cogo /pM|relinquo p/LCSpO|divido /LGM|in fugam do p/p|diligo /PA|interficio p/P|adduco /p|conspicio p/pLCSO|conficio /E|accipio /OAM|studeo /AE|resisto p/p|praesum /pL|noceo /p|praeficio /P|hortor /p|vereor p/pAE|sequor p/p|patior /AE|orior AEMT/|loquor /|proficiscor p/|aggredior p/pC|cohortor /p|progredior p/|certiorem facio /p|committo /E|transeo p/FL|ineo /E|adeo p/PLC|prohibeo p/p|fero /OM|infero /E|differo /EO|confero /OM|refero /OA|suscipio /EA|induco /p|constituo /pO|debeo /AO|jubeo /p|mando /O|paro /EM|consequor p/pA|jungo /OG|conjungo /OG|permoveo /p|impero /GM|demonstro /OL|confirmo /pA|intellego /A|animadverto /AOp|sentio /A|reperio /pOLC|nuntio /AE|polliceor /OA|credo /p|dispono /pO|conscribo /p|traduco p/p|impedio /p|potior /LCOM|veto /p|commoveo /p|eripio /Op|sumo /OA|ostendo /OAL|utor /OAM|tollo /O|desum AMO/p|perspicio /LCSA|adjuvo p/p|administro /EA|appello /P|appropinquo p/LCSp|colloco /pO|comparo /OME|conservo /plO|do /OMA|exploro /LC|expugno p/c|exspecto p/pET|incito /p|laudo /PA|occupo p/LCS|oppugno p/cG|oro /P|perturbo /p|porto /OM|supero p/pF|vasto p/LC|voco /P|compleo X/|contineo /p|habeo /OAp|moneo /p|moveo /Op|obtineo p/LC|pertineo X/|retineo /pO|sustineo p/EA|teneo p/OLCp|terreo pEA/p|timeo p/pEA|video p/pLCSO|ago /p|cognosco /Ap|deduco p/p|defendo p/cp|dimitto /p|duco /p|gero /E|incendo p/cM|instruo p/G|mitto p/pO|occido p/P|pello p/p|peto /LCAOp|pono /OS|premo /p|trado /OCP|vinco p/p|audio p/PE|munio p/c|absum X/|memoria teneo /AE|fugio p/|vivo /|maneo p/|pugno p/|cedo p/|contendo p/|convenio p/|pervenio p/|venio p/|eo p/|exeo p/|morior /|egredior p/|revertor p/|conjuro /|consilium capio /|iter facio p/|proelium committo p/|pedem refero p/|cupio /AOML|servo /plO|efficio /EA|persuadeo /p|inter se do X/";

export interface VerbFrame {
  /** Who can be the subject. */
  subj: FineKind[];
  /** What it can act on (empty = takes no sensible plain object). */
  obj: FineKind[];
}

/** Verb lemma (normalizeAnswer form) → its frame. */
export const SEM_V: Record<string, VerbFrame> = {};
for (const x of SEM_V_TXT.split("|")) {
  const m = x.match(/^(.+?) ([A-Za-z]*)\/([A-Za-z]*)$/);
  if (m) SEM_V[m[1]] = { subj: decode(m[2] || "P"), obj: decode(m[3]) };
}

// ── SEM_A — adjectives: what they can describe (HTML SEM_A_TXT) ──────────

const SEM_A_TXT =
  "barbarus pL|firmus pSO|diligens P|audax p|acer pE|celer P|dubius AE|certus ATL|extremus LTG|superior LTG|summus lA|ulterior L|ultimus LT|medius LT|paratus p|pauci pO|alienus LA|altus lO|angustus l|christianus pA|cupidus P|finitimus Lp|latus l|longus lTE|malus pAE|plenus lO|romanus pL|sanctus PLA|tutus lp|liber p|miser p|integer p|brevis TEL|communis AL|difficilis EAL|facilis EAL|fortis p|gravis EAO|nobilis pC|utilis OAL|idoneus lTO|proximus lT|parvus lOGM|novus lOAE|reliquus pTOM|magnus pLCSOEAM|bonus pLCO|totus lGMTE";

/** Adjective lemma (normalizeAnswer form) → describable noun kinds. */
export const SEM_A: Record<string, FineKind[]> = {};
for (const x of SEM_A_TXT.split("|")) {
  const [w, c] = x.split(" ");
  SEM_A[w] = decode(c);
}

// ── Narrow-object / indirect-object restrictions (HTML OBJ_LEM/IO_LEM) ───

const COMMANDED =
  "legio cohors copiae exercitus equitatus agmen praesidium classis miles eques nauta auxilia acies provincia";

/** Verb lemma → the ONLY object lemmas it sensibly takes. */
export const OBJ_LEM: Record<string, string[]> = {
  infero: "bellum impetus proelium".split(" "),
  impero: "frumentum copia copiae auxilia obses eques miles cohors".split(" "),
  praesum: COMMANDED.split(" "),
  studeo: "virtus gloria pax libertas bellum victoria veritas fides amicitia labor salus".split(" "),
};

/** Verb lemma → the ONLY dative-person lemmas it takes. */
export const IO_LEM: Record<string, string[]> = {
  impero: "civitas gens populus socius oppidum".split(" "),
  praeficio: COMMANDED.split(" "),
};

// ── PREP_FIT — which noun kinds each preposition takes, by case ──────────

export type PrepCase = "acc" | "abl";

/** Per preposition and case; a preposition usually governs only ONE of the
 *  two cases, so entries carry just the case they take. */
export const PREP_FIT: Record<string, Partial<Record<PrepCase, FineKind[]>>> = {
  in: { acc: ["place", "settlement", "structure"], abl: ["place", "settlement", "structure", "group"] },
  sub: { acc: ["place", "settlement", "structure"], abl: ["place", "settlement", "structure", "object"] },
  ad: { acc: ["place", "settlement", "structure", "person", "group"] },
  ante: { acc: ["place", "settlement", "structure", "person", "group", "time", "event"] },
  apud: { acc: ["person", "group"] },
  circum: { acc: ["place", "settlement", "structure"] },
  contra: { acc: ["person", "group", "place", "settlement", "structure"] },
  inter: { acc: ["person", "group", "place"] },
  ob: { acc: ["abstract", "event"] },
  propter: { acc: ["abstract", "event", "mass"] },
  per: { acc: ["place", "settlement", "structure", "time"] },
  post: { acc: ["place", "settlement", "structure", "person", "group", "time", "event"] },
  prope: { acc: ["place", "settlement", "structure", "person", "group"] },
  trans: { acc: ["place"] },
  praeter: { acc: ["place", "settlement", "structure", "person", "group"] },
  ultra: { acc: ["place"] },
  a: { abl: ["place", "settlement", "structure", "person", "group"] },
  ab: { abl: ["place", "settlement", "structure", "person", "group"] },
  cum: { abl: ["person", "group"] },
  de: { abl: ["place", "settlement", "structure", "abstract", "event"] },
  e: { abl: ["place", "settlement", "structure", "group"] },
  ex: { abl: ["place", "settlement", "structure", "group"] },
  pro: { abl: ["person", "group", "place", "settlement", "structure"] },
  sine: { abl: ["person", "group", "object", "abstract", "mass"] },
  prae: { abl: ["place", "settlement", "person", "group"] },
};
// HTML post-pass: wherever a case list has "place" it also takes "feature".
for (const o of Object.values(PREP_FIT)) {
  for (const c of Object.keys(o) as PrepCase[]) {
    const ks = o[c];
    if (ks && ks.includes("place") && !ks.includes("feature")) ks.push("feature");
  }
}

// ── Form→lemma map (the app's pool stores inflected verb FORMS) ──────────
// The HTML keys SEM_V by LEMMA ("oro"); our vocabulary carries the taught
// 3rd-person FORMS ("orat", "orant"). From the step-0 census (scripts/
// semantics-census.ts): 23 of the pool's 24 slot-eligible verb forms resolve
// to a SEM_V lemma; "inquit" (saying verb, defective) is uncatalogued and
// keeps today's behaviour. The copulas sum/fiō have no SEM_V entry (the HTML
// treats them as COPULA, outside the frame tables) — mapped for completeness.

/** Inflected form (normalizeAnswer) → verb lemma (normalizeAnswer). */
export const FORM_LEMMA: Record<string, string> = {
  est: "sum",
  sunt: "sum",
  erat: "sum",
  erant: "sum",
  fit: "fio",
  orat: "oro",
  orant: "oro",
  videt: "video",
  vident: "video",
  laudat: "laudo",
  laudant: "laudo",
  dedit: "do",
  dederunt: "do",
  incolunt: "incolo",
  vicerunt: "vinco",
  audivit: "audio",
  muniverunt: "munio",
  occiderunt: "occido",
  fecerunt: "facio",
  venit: "venio",
  venerunt: "venio",
  posuerunt: "pono",
  agunt: "ago",
};

// ── Lookup helpers (the seam translationGen consults) ─────────────────────

/** The noun's fine kind(s), or undefined when uncatalogued (callers keep
 *  today's behaviour). Keyed by normalizeAnswer(latin). */
export function nounKindsFor(latin: string): FineKind[] | undefined {
  return SEM_N[normalizeAnswer(latin)];
}

/** HTML fits(): does a noun of this kind fit an allowed-kind list? An empty
 *  list fits anything; an UNCATALOGUED noun (undefined) fits anything —
 *  uncatalogued words keep today's behaviour. "thing" in the list matches
 *  every coarse-thing fine kind (HTML COARSE). */
export function fitsKind(
  kind: FineKind[] | undefined,
  allowed: FineKind[],
): boolean {
  if (!kind || kind.length === 0 || allowed.length === 0) return true;
  return kind.some(
    (k) => allowed.includes(k) || (allowed.includes("thing") && coarseKind(k) === "thing"),
  );
}

/** Semantic lookup for a pool word's latin form: direct SEM_V key, else via
 *  FORM_LEMMA. Undefined = uncatalogued (callers keep today's behaviour). */
export function verbFrameFor(latin: string): VerbFrame | undefined {
  const key = normalizeAnswer(latin);
  return SEM_V[key] ?? SEM_V[FORM_LEMMA[key]];
}

/** The verb's SEM_V lemma (direct or via FORM_LEMMA) — the key OBJ_LEM and
 *  IO_LEM are keyed by. */
export function verbLemmaFor(latin: string): string {
  const key = normalizeAnswer(latin);
  return FORM_LEMMA[key] ?? key;
}

/** HTML lemOK(): narrow-object verbs take only their listed object lemmas.
 *  Uncatalogued verbs (no OBJ_LEM entry) allow anything. */
export function narrowObjAllows(verbLatin: string, nounLatin: string): boolean {
  const allowed = OBJ_LEM[verbLemmaFor(verbLatin)];
  if (!allowed) return true;
  return allowed.includes(normalizeAnswer(nounLatin));
}

/** HTML lemOK() for the dative-person side (IO_LEM). Uncatalogued verbs
 *  allow anything. (No frame slot exercises this yet — wired for the
 *  dative/IO stage.) */
export function ioLemmaAllows(verbLatin: string, nounLatin: string): boolean {
  const allowed = IO_LEM[verbLemmaFor(verbLatin)];
  if (!allowed) return true;
  return allowed.includes(normalizeAnswer(nounLatin));
}

/** PREP_FIT: which noun kinds a preposition takes in a given case.
 *  Undefined = uncatalogued preposition (any noun). */
export function prepFitFor(prep: string, c: PrepCase): FineKind[] | undefined {
  return PREP_FIT[normalizeAnswer(prep)]?.[c];
}
