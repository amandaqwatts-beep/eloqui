/**
 * glossText.ts — Engine department: the shared display rules for captured
 * dictionary glosses (owner playtest bugs 2026-12-20, P1 family bugs 5/6/7).
 *
 * The captured vocabulary entries are DICTIONARY entries: they carry
 * parenthetical annotations ("horseman (pl., cavalry)"), alternate meanings
 * ("plan, counsel", "power / authority", "belief, reputation, opinion"),
 * capture braces and superscript footnote digits — and proper-noun entries
 * (Caesar, Italia, Gallia, Rōma, Deus, Maria) carry no article at all.
 * Wherever an entry gloss is RENDERED as a prompt, an exercise surface, or
 * the most-correct form, it must read as the primary sense alone; the full
 * entry (annotations, alternates) stays in the teaching apparatus
 * (explanations, helpful info, correction entries). And a proper-noun lemma
 * never takes a template article — "the Caesar" / "the Italy" is never
 * correct English.
 *
 * Deterministic pure string surgery: no data imports, no Math.random, no
 * LLM. Every assembly site imports from here so the rules live in ONE place.
 */

/** Superscript footnote digits the printed headwords/glosses carry. */
function stripFootnoteDigits(s: string): string {
  return s.replace(/[\u00b9\u00b2\u00b3\u2070-\u209f]/g, "");
}

/** Remove parenthetical annotations, nested-aware — "(pl., cavalry)",
 *  "(a large island)", "(of time or place)" all vanish, even nested. */
export function stripGlossAnnotations(s: string): string {
  let out = "";
  let depth = 0;
  for (const c of s) {
    if (c === "(") {
      depth++;
      continue;
    }
    if (c === ")") {
      depth = Math.max(0, depth - 1);
      continue;
    }
    if (depth === 0) out += c;
  }
  return out;
}

/**
 * The entry's PRIMARY sense, cleaned for display: capture braces and
 * superscript footnote digits stripped, parenthetical annotations removed,
 * then the FIRST top-level alternate kept (Henle prints the primary meaning
 * first — "plan, counsel" → "plan"; "power / authority" → "power"; "I set
 * up; I determine — ; infin." → "I set up"; construction notes after a dash
 * drop). Whitespace collapsed. An article the gloss itself carries ("the
 * Calends", "a Roman", "the state") is KEPT — this rule governs only the
 * entry's own text; the template's article is handled separately
 * (fillEnglishTemplate + dedupeArticles at the frame sites).
 *
 * Empty string only when nothing displayable survives — callers fall back
 * to the raw entry rather than rendering an empty slot.
 */
export function displayGloss(english: string): string {
  const cleaned = stripGlossAnnotations(
    stripFootnoteDigits(english.replace(/[{}]/g, "")),
  );
  // Top-level alternate separators: "," ";" "/" and the em/en dash (with or
  // without surrounding spaces). A spaced hyphen is a dash too ("I think -
  // I order"); a hyphen INSIDE a word ("well-being") is untouched.
  const first = cleaned.split(/[;,/—–]|\s-\s/)[0] ?? "";
  return first.replace(/\s+/g, " ").trim();
}

/**
 * A proper-noun entry: the LATIN headword's first word is capitalized.
 * Every capitalized headword in the captured Books is a proper name
 * (Caesar, Italia, Gallia, Rōma, Deus, Maria, Iēsūs, Sicilia, Athēnae,
 * Rhodus) or a substantivized proper adjective whose own gloss carries its
 * article ("a Roman", "a Gaul") — none of them takes a template article.
 * Common nouns, verbs, adverbs are lowercase in the captures (urbs, orat),
 * and verb glosses start with the pronoun "I" — so the LATIN side, never
 * the English gloss, is the signal.
 */
export function isProperNounEntry(latin: string): boolean {
  const head = latin.split(/[\s,]/)[0].trim();
  return /^[A-ZĀĒĪŌŪ]/.test(head);
}

/**
 * Fill a frame's English template with the slot glosses. A proper-noun
 * filler never takes the template's article (the "the {role}" prefix
 * collapses away — "the {subject}" → "{subject}" → "Caesar"); every other
 * filler keeps it. Glosses that carry their OWN article ("a Roman", "the
 * Calends") are collapsed with the template's article by the caller's
 * dedupeArticles pass.
 */
export function fillEnglishTemplate(
  template: string,
  glosses: Record<string, string>,
  properRoles: Set<string>,
): string {
  let out = template;
  for (const [role, gloss] of Object.entries(glosses)) {
    if (properRoles.has(role)) {
      out = out.replace(
        new RegExp(`\\b(?:the|a|an)\\s+\\{${role}\\}`, "gi"),
        `{${role}}`,
      );
    }
    out = out.split(`{${role}}`).join(gloss);
  }
  return out;
}
