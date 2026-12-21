/**
 * neuralPhonemes.ts — Engine department: OUR planner's phonemes → the neural
 * voice's phoneme alphabet (audio-overhaul-v2 Part 3).
 *
 * The neural renderer (Kokoro-82M via kokoro-js) consumes PHONEME TOKEN IDS,
 * not text — its own graphemizer (espeak-ng) is never on the Latin path. This
 * module is the bridge: planLatinWord's IPA tokens (macron length + §§9–13
 * stress, ipaConverter.ts) are rewritten into the model's char-level phoneme
 * alphabet so the model renders OUR pronunciation plan.
 *
 * The model's alphabet is a 115-symbol espeak-style IPA inventory
 * (onnx-community/Kokoro-82M-v1.0-ONNX tokenizer.json, captured 2026-12-14 —
 * KOKORO_PHONEME_ALPHABET below). Coverage of every Latin planner token was
 * verified against that snapshot; LATIN_TOKEN_TO_KOKORO records exactly how
 * each one maps, including the documented compromises:
 *   - Latin trill/tap r → ɹ (the model's only trained rhotic; "r"/"ɾ" exist in
 *     the alphabet but are not trained on this English-only model's data).
 *   - Classical kʰ/pʰ/tʰ → kʰ/pʰ/tʰ (the aspiration mark IS in the alphabet).
 *   - Labiovelar kʷ/kw → k + w (no labialization mark in the alphabet).
 *   - Diphthong offglide ̯ (unreleased) is dropped: aɪ̯ → a + ɪ, au̯ → a + ʊ.
 *   - Classical gn cluster → ɡ + n.
 * Prosody travels as symbols the model knows: ˈ anchored to the stressed
 * syllable's VOWEL (its one primary-stress mark) and ː after macron vowels
 * (its length mark). 2026-12-21 (owner playtest "eliterra"/"eporta"): ˈ rides
 * the stressed syllable's NUCLEUS, never its onset — the model was trained on
 * espeak-ng phoneme strings where ˈ sits immediately before the stressed
 * vowel; a sequence-leading "ˈ + consonant" ("ˈtɛrra", "ˈpɔrta" — every word
 * with word-initial stress + a consonantal onset) is out of that distribution
 * and the model hallucinates a leading voiced vowel (~70–80 ms before any
 * burst — heard as "e-li-terra", "e-porta") and mangles the onset. Vowel-anchored
 * stress renders the consonant burst first (verified against the model's own
 * espeak path); "ˈ + vowel" at sequence start is in-distribution (espeak emits
 * it for vowel-initial stressed words, e.g. "ˈoʊpən").
 *
 * Pure TypeScript: zero imports from browser-only code (kokoro-js is imported
 * dynamically in neuralVoice.ts), so Bun tests can assert the full mapping.
 */

import { planLatinText, type WordPlan } from "~/engine/ipaConverter";
import type { LatinMode } from "~/engine/ipaConverter";

/**
 * Captured snapshot of the model's phoneme alphabet (tokenizer.json vocab,
 * onnx-community/Kokoro-82M-v1.0-ONNX, fetched and verified 2026-12-14).
 * Order is irrelevant; used defensively at runtime (neuralVoice.ts drops any
 * char that is not in the live tokenizer's vocab) and in tests.
 */
export const KOKORO_PHONEME_ALPHABET: readonly string[] = [
  "$", ";", ":", ",", ".", "!", "?", "—", "…", '"', "(", ")", "“", "”",
  " ", "̃", "ʣ", "ʥ", "ʦ", "ʨ", "ᵝ", "ꭧ",
  "A", "I", "O", "Q", "S", "T", "W", "Y", "ᵊ",
  "a", "b", "c", "d", "e", "f", "h", "i", "j", "k", "l", "m", "n", "o",
  "p", "q", "r", "s", "t", "u", "v", "w", "x", "y", "z",
  "ɑ", "ɐ", "ɒ", "æ", "β", "ɔ", "ɕ", "ç", "ɖ", "ð", "ʤ", "ə", "ɚ", "ɛ",
  "ɜ", "ɟ", "ɡ", "ɥ", "ɨ", "ɪ", "ʝ", "ɯ", "ɰ", "ŋ", "ɳ", "ɲ", "ɴ", "ø",
  "ɸ", "θ", "œ", "ɹ", "ɾ", "ɻ", "ʁ", "ɽ", "ʂ", "ʃ", "ʈ", "ʧ", "ʊ", "ʋ",
  "ʌ", "ɣ", "ɤ", "χ", "ʎ", "ʒ", "ʔ", "ˈ", "ˌ", "ː", "ʰ", "ʲ",
  "↓", "→", "↗", "↘", "ᵻ",
];

/** Every Latin planner IPA token → the model alphabet's chars, in order. */
export const LATIN_TOKEN_TO_KOKORO: Readonly<Record<string, string>> = {
  // Short vowels
  a: "a",
  ɛ: "ɛ",
  i: "i",
  ɔ: "ɔ",
  u: "u",
  // Long (macron) vowels — the model's length mark carries the length
  "aː": "aː",
  "eː": "eː",
  "iː": "iː",
  "oː": "oː",
  "uː": "uː",
  // Diphthongs (the unreleased offglide ̯ is dropped — not in the alphabet)
  "aɪ̯": "aɪ",
  "ɔɪ̯": "ɔɪ",
  "au̯": "aʊ",
  "ɛi̯": "ɛɪ",
  // Plain consonants (Latin g maps to the IPA ɡ the model is trained on)
  p: "p", b: "b", t: "t", d: "d", k: "k", g: "ɡ",
  f: "f", v: "v", s: "s", z: "z", ʃ: "ʃ", h: "h",
  m: "m", n: "n", ɲ: "ɲ", l: "l", r: "ɹ", // trill → the model's trained rhotic
  j: "j", w: "w",
  // Classical aspirates — the aspiration mark ʰ IS in the alphabet
  "kʰ": "kʰ", "pʰ": "pʰ", "tʰ": "tʰ",
  // Labiovelar — no labialization mark; k + w is the alphabet's spelling
  "kʷ": "kw", kw: "kw",
  // Affricates (ecclesiastical c/g/ti/sc before e/i/ae/oe)
  "tʃ": "ʧ", "dʒ": "ʤ", ts: "ʦ",
  // Classical gn cluster
  gn: "ɡn",
};

// Prosody marks the model knows natively.
const STRESS_MARK = "ˈ";
const LENGTH_MARK = "ː";
const WORD_GAP = " ";
const PAUSE_CHAR: Record<string, string> = { ",": ",", ";": ";", ":": ":", ".": ".", "!": "!", "?": "?" };

/** The mapped chars for one planner token (or "" when unmapped). */
function mapToken(ipa: string): string {
  if (ipa in LATIN_TOKEN_TO_KOKORO) return LATIN_TOKEN_TO_KOKORO[ipa];
  // Unknown token: fall back to a direct pass-through when every char of the
  // token is itself a model symbol (e.g. single-char phonemes not in the
  // table); otherwise drop it — never feed the model an unseen char.
  return [...ipa].every((ch) => KOKORO_PHONEME_ALPHABET.includes(ch)) ? ipa : "";
}

// ── Segmentation (mirrors speechSynth's word/pause split, minus timing) ──
type Piece = { kind: "word"; text: string } | { kind: "pause"; ch: string };

function isLatinLetter(ch: string): boolean {
  return /[a-zA-Z]/.test(ch) || "āēīōūȳĀĒĪŌŪȲ".includes(ch);
}

function segment(text: string): Piece[] {
  const pieces: Piece[] = [];
  let word = "";
  const flush = () => {
    if (word.length > 0) {
      pieces.push({ kind: "word", text: word });
      word = "";
    }
  };
  for (const ch of text) {
    if (isLatinLetter(ch)) {
      word += ch;
    } else if (/\s/.test(ch)) {
      flush();
    } else if (ch in PAUSE_CHAR) {
      flush();
      pieces.push({ kind: "pause", ch: PAUSE_CHAR[ch] });
    }
    // every other character (quotes, dashes, digits, …) is dropped
  }
  flush();
  return pieces;
}

/** One planned word → mapped phoneme chars, ˈ on the stressed syllable's
 *  VOWEL (espeak convention — see the header note; never before the onset). */
function wordToKokoroIpa(plan: WordPlan): string {
  let out = "";
  for (const syll of plan.syllables) {
    for (let pi = 0; pi < syll.phonemes.length; pi++) {
      const ipa = syll.phonemes[pi];
      const isNucleus = pi === syll.nucleusIndex;
      // ˈ rides the stressed syllable's NUCLEUS, not its onset: the model's
      // training distribution anchors primary stress to the vowel (espeak-ng),
      // and a sequence-leading "ˈ + consonant" hallucinates a leading vowel
      // (owner bugs 2026-12-21: "eliterra" / "eporta").
      if (isNucleus && syll.stressed) out += STRESS_MARK;
      let mapped = mapToken(ipa);
      // Macron length rides the model's ː mark: a long nucleus spelled without
      // one gets it appended (belt-and-braces; LONG_VOWEL tokens carry it).
      if (isNucleus && syll.nucleusLong && !mapped.includes(LENGTH_MARK)) {
        mapped += LENGTH_MARK;
      }
      out += mapped;
    }
  }
  return out;
}

/**
 * Plan Latin TEXT through OUR planner and rewrite it into the neural voice's
 * phoneme alphabet — the string the renderer tokenizes into phoneme IDs.
 * Every emitted char is a member of the model's alphabet; words are separated
 * by spaces; punctuation pauses ride the model's own pause symbols.
 */
export function latinTextToKokoroIpa(text: string, mode: LatinMode): string {
  const pieces = segment(text);
  let out = "";
  let pendingGap = false; // a space is owed before the next word (word gap or post-punctuation)
  for (const piece of pieces) {
    if (piece.kind === "pause") {
      out += piece.ch; // punctuation attaches directly (espeak-stream style)
      pendingGap = true;
      continue;
    }
    const plans = planLatinText(piece.text, mode);
    const words: string[] = [];
    for (const plan of plans) {
      if (!plan) continue; // unparsable (no vowels) → nothing to speak
      const ipa = wordToKokoroIpa(plan);
      if (ipa.length > 0) words.push(ipa);
    }
    if (words.length > 0) {
      if (pendingGap || out.length > 0) out += WORD_GAP;
      out += words.join(WORD_GAP);
      pendingGap = false;
    }
  }
  return out;
}

/**
 * Drop chars the live tokenizer does not know (defensive belt-and-braces over
 * the captured alphabet; also tolerates alphabet drift in a model update).
 */
export function filterToAlphabet(ipa: string, alphabet: ReadonlySet<string>): string {
  return [...ipa].filter((ch) => alphabet.has(ch)).join("");
}
