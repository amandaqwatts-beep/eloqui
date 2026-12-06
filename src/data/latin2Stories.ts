// Verbum — Latin 2 (Henle Second Year Latin, 1943): Path 1 story captures.
//
// ⚠️ READING CONTENT, NOT DRILL ANSWERS. Part II's adapted Caesar stories are
// the book's own reading sequence (Path 1, pp. 17–265); STORIES 1–7 ARE
// CAPTURED HERE. This file carries the captured story apparatus keyed by the
// LATIN2_STRUCTURE Part II section ids, following the spine capture pattern
// (LATIN2_SECTION_EXERCISES / LATIN2_SECTION_VOCAB in data/latin2.ts): keyed
// map, section id → story; a section's status flips to "captured" when its
// key appears here with pages.
//
// Owner directives encoded here (book doctrine rev 81; generation directive
// 2026-11-21; capture method pull-don't-rephrase):
//   • Latin text VERBATIM in natural reading chunks, macrons as printed,
//     superscript footnote markers preserved in the text; marginal line
//     numbers ride the chunk they anchor (lineNo), or the block's
//     `marginalLines` where the photo-read pinned the numbers but not their
//     word anchors (Story 2's running paragraphs).
//   • WORDS TO REMEMBER blocks as VocabularyItem[] (latin = headword +
//     genitive as printed; english = gloss; pronunciation = the book's own
//     respelling where printed).
//   • Footnotes VERBATIM, with their printed numbers; a footnote's Grammar §
//     citation is mirrored into grammarRefs (printed §-numbers, never
//     remapped to the 1980 Grammar numbering — that mapping is invention).
//   • Plates / diagrams / feature boxes as one-liners in the page notes.
//   • Drill material the story apparatus implies is recorded as ExerciseSpec
//     fields for the live generators (engine/generators.ts) — never as
//     transcribed exercises. No printed exercise is transcribed (the story
//     apparatus prints none; its vocab, line-numbered Latin and §-refs are
//     the generative scope).
//   • OCR-uncertain readings stay as flags in the page notes, never silently
//     corrected. "…" inside footnote text is the precapture's own elision of
//     a longer footnote (the photo-read's shorthand), never the book's.
//
// Source: research/henle-owner-notes/latin2-path1-precapture.md (research
// photo-reads of the owner's archive; IMG ids = provenance).
//
// Rendering seam: not yet wired — story sections are data-complete here;
// the shell's open path (four-phase lesson) remains the Part IV spine's.

import type { VocabularyItem } from "./latinLessons";
import type { ExerciseSpec } from "../engine/exerciseSpec";

/** One verbatim Latin reading chunk (a natural sentence/clause group). */
export interface Latin2StoryChunk {
  /** The Latin VERBATIM — macrons and superscript footnote markers as printed. */
  text: string;
  /** The marginal line number printed at this chunk (right-margin census). */
  lineNo?: number;
  /** Marginal line numbers printed within this block whose word anchors the
   *  photo-read did not pin (running-paragraph set text). */
  marginalLines?: number[];
  /** The footnote markers this chunk carries (machine mirror of the
   *  superscripts in `text`). */
  footnoteNos?: number[];
  /** Carry-over marker from the precapture (the chunk continues/continues
   *  from the adjacent folio). */
  runsOnto?: string;
}

/** One printed footnote, verbatim, with its printed number. */
export interface Latin2StoryFootnote {
  no: number;
  /** The footnote text VERBATIM as printed. */
  text: string;
  /** Henle Grammar § numbers the footnote cites, as printed (e.g. "633" for
   *  "Gr. 633") — never remapped to the 1980-Grammar numbering. */
  grammarRefs?: string[];
  /** Carry-over marker from the precapture (the footnote runs onto a folio). */
  runsOnto?: string;
}

/** One folio of the story: everything the page carries. */
export interface Latin2StoryPage {
  folio: number;
  /** The owner-archive image the page was read from (provenance). */
  image?: string;
  /** The page's printed heads/sub-heads, verbatim, in order. */
  heads?: string[];
  /** The page's Latin reading chunks, in print order. */
  latin?: Latin2StoryChunk[];
  /** The page's WORDS TO REMEMBER block (singular "WORD TO REMEMBER" where
   *  the book prints one entry). */
  wordsToRemember?: VocabularyItem[];
  /** The page's footnotes, verbatim, in printed order. */
  footnotes?: Latin2StoryFootnote[];
  /** Apparatus one-liners: plates, diagrams, feature boxes, English-only
   *  matter, OCR flags, W-t-R § citations. Flags are never silently applied. */
  notes?: string[];
}

/** One captured story (a Part II Caesar reading). */
export interface Latin2Story {
  /** The LATIN2_STRUCTURE section id this capture fills. */
  sectionId: string;
  /** The book's own story head, verbatim. */
  title: string;
  /** Printed folio span of the story ([first, last], plates included). */
  folioRange: [number, number];
  /** The folios in print order (text pages and Latin-free plate pages). */
  pages: Latin2StoryPage[];
  /** Every Grammar § the story's apparatus cites, as printed, deduped. */
  grammarRefs: string[];
  /** The story's marginal-line census as the photo-read recorded it. */
  lineCensus?: string;
  /** Drill material the apparatus implies — ExerciseSpec records for the
   *  live generators, ids namespaced sy-s{story}-*. No printed exercise is
   *  transcribed anywhere in this file. */
  specs: ExerciseSpec[];
}

/** Story 1's §-refs as printed (fn + W-t-R cites, deduped, print order). */
const STORY_1_GRAMMAR_REFS = [
  "81",
  "331-332",
  "567",
  "633",
  "639",
  "731",
  "761",
  "771",
  "774",
  "823",
  "915-917",
  "917",
  "920",
  "921",
];

/** Story 1's W-t-R headwords (first form of each entry), in book order. */
const STORY_1_VOCAB_LEMMAS = [
  "Belgae",
  "lingua",
  "mercātor",
  "praetereā",
  "Germānus",
  "Rhēnus",
  "quā dē causā",
  "Helvētius",
  "quoque",
  "Orgetorīx",
  "cupiditās",
  "conjūrātiō",
  "Jūra",
  "Sēquanus",
  "Rhodanus",
  "profectiō",
  "lēgātiō",
  "Haeduus",
  "omnīnō",
  "Bojī",
  "domō",
  "multō",
  "fluō",
  "Allobrogēs",
  "rīpa",
  "inquiunt",
  "concēdō",
  "spatium",
  "intereā",
  "perdūcō",
  "castellum",
  "mōs",
  "sī",
  "mūnītiō",
  "Titus Labiēnus",
  "circum",
  "hiemō",
  "quā",
  "Alpēs",
  "inde",
  "extrā",
  "jam",
  "paene",
  "cōnspectus",
  "līberī",
  "servitūs",
  "explōrātor",
  "quārtus",
  "vērō",
  "vigilia",
  "nōndum",
  "amplius",
  "āvertō",
  "fugitīvus",
  "commūtō",
  "convertō",
  "ā novissimō agmine",
  "īnsequor",
  "triplex",
  "veterānus",
  "jugum",
  "Gallia Citerior",
  "sarcina",
  "succēdō",
  "tandem",
  "dēfessus",
  "circiter",
  "claudō",
  "latus",
  "circumveniō",
  "anceps",
  "objiciō",
  "conjiciō",
  "supersum",
  "triduum",
  "dēditiō",
  "prōjiciō",
  "eō",
  "poscō",
  "perterreō",
  "perfuga",
];

// ── Story 1 — 1. THE HELVETIAN DRIVE TO THE WEST (f.17–50) ───────────────

const STORY_1: Latin2Story = {
  sectionId: "part2-story-1-helvetii",
  title: "1. THE HELVETIAN DRIVE TO THE WEST",
  folioRange: [17, 50],
  pages: [
    {
      folio: 17,
      image: "IMG_1154",
      heads: ["1. THE HELVETIAN DRIVE TO THE WEST", "THE SCENE OF OPERATIONS"],
      footnotes: [
        {
          no: 1,
          text:
            "The Latin text is frequently simplified but it is based throughout on Caesar's own account.",
        },
      ],
      notes: [
        "English intro paras (pro-Roman/anti-Roman parties in every border tribe; Caesar's interference in the Helvetian affair = beginning of Roman imperialistic expansion into the whole of Gaul).",
        "Closing italicized Latin: \"Bellum continenter gerunt!\"; mid-paragraph italic: triplex aciēs.",
      ],
    },
    {
      folio: 18,
      image: "IMG_1155",
      notes: [
        'MGM plate "THE SHADOW OF A CONQUEROR FALLS ACROSS EUROPE" — Latin-free.',
      ],
    },
    {
      folio: 19,
      image: "IMG_1156",
      latin: [
        {
          text:
            "Gallia¹ est omnis dīvīsa in partēs trēs quārum ūnam incolunt Belgae, aliam incolunt Aquītānī,² tertiam incolunt Gallī.",
          footnoteNos: [1, 2],
        },
        {
          text: "Hī³ omnēs linguā,⁴ lēgibus, aliīsque rēbus multīs inter sē differunt.",
          footnoteNos: [3, 4],
        },
        { text: "Garumna⁵ flūmen Gallōs ab Aquītānīs² dīvidit.", footnoteNos: [5, 2] },
        {
          text: "Matrona⁶ et Sēquana⁷ Gallōs ā Belgīs dīvidunt.",
          lineNo: 5,
          footnoteNos: [6, 7],
        },
        {
          text:
            "Hōrum⁸ omnium fortissimī sunt Belgae⁹ nam ā prōvinciā nostrā longissimē absunt et mercātōrēs¹⁰ ad eōs nōn saepe veniunt.¹¹",
          footnoteNos: [8, 9, 10, 11],
        },
      ],
      wordsToRemember: [
        { latin: "Belgae, Belgārum", english: "the Belgians", gender: "m." },
        { latin: "lingua, ae", english: "tongue, language" },
        { latin: "mercātor, mercātōris", english: "merchant" },
      ],
      footnotes: [
        {
          no: 1,
          text:
            "Gallia . . . omnis: Gallia was used in two different meanings. In a wide sense (as used here) it included the lands of the Belgians, the Aquitanians, and the Gauls. In a narrow sense it meant the part of Gaul inhabited by the Gallī. Compare our use of America … By using omnis here Caesar makes it clear that he is using Gallia in a wide sense. Translate: Gaul, taken as a whole . . .",
        },
        { no: 2, text: "Aquītānī, Aquītānōrum, the Aquitanians (ăk wī tā'nī ăns)." },
        { no: 3, text: "What are the antecedents of hī?" },
        {
          no: 4,
          text:
            "The Aquitanians spoke Spanish dialects; the language of the Gauls and Belgians is related to Welsh.",
        },
        { no: 5, text: "Garumna, ae, Garonne, a river." },
        { no: 6, text: "Matrona, ae, Marne, a river." },
        { no: 7, text: "Sēquana, ae, Seine, a river." },
        { no: 8, text: "Name the antecedents of hōrum." },
        {
          no: 9,
          text:
            "King Albert of Belgium quoted this sentence to his people during the German invasion of 1914.",
        },
        {
          no: 10,
          text: "Roman businessmen were trading in Gaul long before the Roman conquest.",
        },
        {
          no: 11,
          text:
            "Thus the Belgians were less influenced by the civilization and luxury in-",
          runsOnto: "f.20",
        },
      ],
    },
    {
      folio: 20,
      image: "IMG_1157",
      heads: ["THE 'FIGHTING' HELVETIANS"],
      latin: [
        {
          text:
            "Praetereā, proximi sunt Germānīs, quī trāns Rhēnum incolunt, quībuscum continenter¹² bellum gerunt.¹³",
          footnoteNos: [12, 13],
        },
        {
          text:
            "Quā dē causā Helvētiī quoque reliquōs Gallōs¹⁴ virtūte superant, nam saepe cum Germānīs contendunt.¹⁵",
          lineNo: 10,
          footnoteNos: [14, 15],
        },
        {
          text:
            "Aut enim suīs fīnibus eōs prohibent, aut ipsī in eōrum fīnibus bellum gerunt.",
        },
      ],
      wordsToRemember: [
        { latin: "praetereā", english: "besides, furthermore", type: "adv." },
        { latin: "Germānus, ī", english: "German" },
        { latin: "Rhēnus, ī", english: "Rhine, the river" },
        { latin: "quā dē causā", english: "lit., for which reason; wherefore, therefore" },
        { latin: "Helvētius, ī", english: "Helvetian", pronunciation: "hēl vē'shăn" },
        { latin: "quoque", english: "also", type: "adv." },
      ],
      footnotes: [
        {
          no: 11,
          text:
            "…in-troduced by the Romans and led, therefore, a hardier and simpler life. How would this help explain omnium fortissimī? The Romans had had a province in southern Gaul for over sixty years (since 121 B.C.).",
          runsOnto: "continuation from f.19",
        },
        {
          no: 12,
          text: "continenter, adv., without interruption, continuously, continually.",
        },
        {
          no: 13,
          text:
            "The old, old story noted here by Caesar has remained true ever since. The Rhine and the land about it (Alsace, Lorraine, the Saar Valley) have been the prize of many a struggle … Maginot Line and the Siegfried Line … battle once more surged through these lands.",
        },
        {
          no: 14,
          text:
            "Is Gallōs used here to refer to the inhabitants of Gallia omnis or of the tertia pars?",
        },
        {
          no: 15,
          text:
            "The Rhine was regarded as the natural boundary of the German lands, but the Germans were pressing hard against the frontier … Thus the Germans were carrying out a policy of subjugation and conquest in Gaul and so were direct rivals of Caesar and the Roman power. Caesar would have to meet this threat as well.",
        },
      ],
    },
    {
      folio: 21,
      image: "IMG_1158",
      heads: ["ORGETORIX CONSPIRES TO BECOME DICTATOR OF ALL GAUL"],
      latin: [
        {
          text: "Apud Helvētiōs longē nōbilissimus et dītissimus¹⁶ fuit Orgetorīx.¹⁷",
          footnoteNos: [16, 17],
        },
        {
          text: "Is, rēgnī cupiditāte inductus, conjūrātiōnem nōbilitātis¹⁸ fēcit.",
          lineNo: 15,
          footnoteNos: [18],
        },
        { text: "Tōtīus enim Galliae imperium cupīvit." },
        {
          text:
            "Helvētiī locī nātūrā undique continentur; ūnā ex¹⁹ parte flūmine Rhēnō, lātissimō²⁰ atque altissimō, quī Helvētiōs ā Germānīs dīvidit; alterā ex parte monte Jūrā altissimō, quī Sēquanōs ab Helvētiīs dīvidit; tertiā ex parte lacū²¹ Lemannō²² et flūmine Rhodanō, quī prōvinciam nostram ab Helvētiīs dīvidit.",
          lineNo: 20,
          footnoteNos: [19, 20, 21, 22],
        },
      ],
      wordsToRemember: [
        { latin: "Orgetorīx, Orgetorīgis", english: "Orgetorix", pronunciation: "ôr jet'ŏ rīks" },
        { latin: "cupiditās, cupiditātis", english: "desire, eagerness" },
        { latin: "conjūrātiō, conjūrātiōnis", english: "conspiracy, plot" },
        { latin: "Jūra, ae", english: "the Jura Mountains", pronunciation: "joo'rä" },
        { latin: "Sēquanus, ī", english: "Sequanian", pronunciation: "sē kwā'nī ăm" },
        { latin: "Rhodanus, ī", english: "the Rhone, a river", pronunciation: "rōn" },
      ],
      footnotes: [
        { no: 16, text: "dītissimus, a, um, richest, wealthiest." },
        {
          no: 17,
          text:
            "What would be the normal position of the word Orgetorīx? Notice how the unusual position emphasizes the important character.",
        },
        { no: 18, text: "nōbilitās, nōbilitātis, the nobility." },
        {
          no: 19,
          text:
            "Note that a short preposition often stands between its object and a modifying adjective. Find the boundaries of the Helvetian lands on the map, page 22.",
        },
        {
          no: 20,
          text:
            "When the Latin superlative is used alone (without omnium) it is generally best translated by very. Thus, very wide, not widest.",
        },
        { no: 21, text: "lacus, ūs, lake." },
        { no: 22, text: "Lemannus, ī, (the lake) of Geneva." },
      ],
    },
    {
      folio: 22,
      image: "IMG_1159",
      notes: [
        'Full-page map "The Land toward which the Helvetians Directed Their March" — Latin-free.',
      ],
    },
    {
      folio: 23,
      image: "IMG_1160",
      heads: [
        "THE HELVETIANS AGREE TO THE PROPOSAL OF ORGETORIX",
        "THE SECRET DIPLOMACY OF ORGETORIX",
      ],
      latin: [
        { text: "Quā dē causā nōn facile fīnitimīs bellum īnferre poterant." },
        { text: "Bellī autem atque glōriae cupidī erant." },
        {
          text:
            "Itaque hīs rēbus adductī et auctōritāte Orgetorīgis permōtī, cōnstituērunt dē fīnibus suīs cum omnibus cōpiīs exīre.",
        },
        {
          text: "Omnia quae ad profectiōnem pertinēbant comparāvērunt.²³",
          lineNo: 25,
          footnoteNos: [23],
        },
        {
          text: "Jūmentōrum²⁴ et carrōrum²⁵ quam maximum numerum parāvērunt.",
          footnoteNos: [24, 25],
        },
        { text: "Magnam cōpiam frūmentī parāvērunt." },
        {
          text: "Cum proximīs cīvitātibus pācem et amīcitiam cōnfīrmāvērunt.",
          lineNo: 30,
        },
        { text: "Orgetorīx lēgātiōnem ad cīvitātēs fīnitimās suscēpit." },
        {
          text:
            "Casticus,²⁶ Sēquanus, auctōritāte Orgetorīgis inductus, rēgnum in cīvitāte suā occupāre cōnstituit.",
          footnoteNos: [26],
        },
        {
          text:
            "Dumnorīx,²⁷ Haeduus, quoque ab Orgetorīge inductus, rēgnum in cīvitāte suā occupāre cōnstituit.²⁸",
          lineNo: 35,
          footnoteNos: [27, 28],
          runsOnto: "footnote 28 continues (tail not re-seen — verify)",
        },
      ],
      wordsToRemember: [
        {
          latin: "profectiō, profectiōnis",
          english: "setting out, departure (cf. proficīscor, depart)",
        },
        { latin: "lēgātiō, lēgātiōnis", english: "embassy, legation (cf. lēgātus)" },
        { latin: "Haeduus, ī", english: "Haeduan", pronunciation: "hēd'ú ăm" },
      ],
      footnotes: [
        {
          no: 23,
          text:
            "The Helvetians planned to make their preparations in two years. They intended to set out in 58 B.C.",
        },
        { no: 24, text: "jūmentum, ī, yoke-animal (cattle, mules, and horses)." },
        { no: 25, text: "carrus, ī, wagon, cart." },
        { no: 26, text: "Casticus, ī, Casticus, a Sequanian noble." },
        {
          no: 27,
          text: "Dumnorīx, Dumnorīgis, Dumnorix (dŭm'nó rīks), an Haeduan noble.",
        },
        {
          no: 28,
          text:
            "Orgetorix used the opportunity thus afforded to make secret agreements with Casticus and Dumnorix for the conquest and partition of Gaul. He in-",
          runsOnto: "f.25? (tail not re-seen — verify at capture)",
        },
      ],
    },
    {
      folio: 25,
      image: "IMG_1162",
      heads: ["THE HELVETIANS CONTINUE THEIR PLANS", "THEY DECIDE TO TREK THROUGH THE ROMAN PROVINCE"],
      latin: [
        {
          text:
            "Post Orgetorīgis mortem, Helvētiī tamen id quod cōnstituerant facere cōnābantur.",
        },
        { text: "Ex fīnibus suīs cum omnibus cōpiīs exīre parābant." },
        {
          text:
            "Cum omnia quae ad profectiōnem pertinent parāvissent, oppida sua omnia incēndērunt.³⁰",
          lineNo: 45,
          footnoteNos: [30],
        },
        {
          text:
            "Praetereā frūmentum omne praeter id quod³¹ sēcum ferre cōnstituerant incēndērunt.",
          footnoteNos: [31],
        },
        {
          text:
            "Rauracī³² et Tulingī³³ et Latobrīgī,³⁴ fīnitimī, ab Helvētiīs inductī, cum eīs exiērunt.",
          lineNo: 50,
          footnoteNos: [32, 33, 34],
        },
        { text: "Helvētiī Bojōs quoque sociōs sibi jungēbant." },
        {
          text:
            "Erant omnīnō itinera duo quibus itineribus domō exīre possent;³⁵ ūnum per Sēquanōs, angustum et difficile,³⁶ inter montem Jūram",
          footnoteNos: [35, 36],
          runsOnto: "f.26 (\"et flūmen Rhodanum …\")",
        },
      ],
      wordsToRemember: [
        { latin: "omnīnō", english: "in all, altogether, entirely", type: "adv." },
        { latin: "Bojī, Bojōrum", english: "the Boii", pronunciation: "boi'ī" },
        { latin: "domō", english: "from home" },
      ],
      footnotes: [
        {
          no: 30,
          text:
            "The Helvetians burned twelve towns and four hundred villages before setting out. … Napoleon III, who made a thorough study of Caesar's campaign, estimated that the Helvetians would need 6,000 wagons and 24,000 yoke animals (jūmenta). Their baggage train would stretch seventy-nine miles in single file.",
        },
        { no: 31, text: "They planned to take provisions for three months." },
        { no: 32, text: "Rauracī, Rauracōrum, the Rauraci (ró'rā sī)." },
        { no: 33, text: "Tulingī, Tulingōrum, the Tulingī (tŭ lĭn'jī)." },
        { no: 34, text: "Latobrīgī, Latobrīgōrum, the Latobrigī (lā töb'rī jī)." },
        {
          no: 35,
          text: "possent; subjunctive in a relative characteristic clause, Gr. 633.",
          grammarRefs: ["633"],
        },
        {
          no: 36,
          text:
            "This road ran along the north bank of the Rhone into the territory of the Sequani. The road itself was so narrow that the wagons could scarcely get",
          runsOnto: "f.26",
        },
      ],
      notes: [
        "⚠ fn 29 not seen in this page's block — numbering jumps 28→30 on the photo; verify fn 29 exists (possibly on f.24 illus page).",
        "OCR: faint tiny superscript after \"domō\" in the \"Erant omnīnō\" line — read as noise at this resolution; footnotes run 30–36 so any marker there would be anomalous; re-check at capture.",
        "W-t-R line \"domō\" cites Gr. 915-917 (recorded in the story's grammarRefs).",
      ],
    },
    {
      folio: 26,
      image: "IMG_1163",
      heads: ["THE NEWS REACHES CAESAR. HE ACTS SWIFTLY"],
      latin: [
        {
          text:
            "et flūmen Rhodanum; alterum per prōvinciam nostram, multō facilius.",
          lineNo: 55,
          runsOnto: "carry-over from f.25",
        },
        {
          text:
            "Nam facile trānsīre potuērunt Rhodanum, quī fluit inter fīnēs Helvētiōrum et Allobrogum quī nūper ab Rōmānīs pācātī erant.",
        },
        {
          text:
            "Extrēmum oppidum Allobrogum proximumque Helvētiōrum fīnibus est Genava.³⁷",
          footnoteNos: [37],
        },
        { text: "Ex eō oppidō pōns ad Helvētiōs pertinet.", lineNo: 60 },
        { text: "Itaque Helvētiī per fīnēs Allobrogum īre cōnstituērunt." },
        {
          text:
            "Cum omnēs rēs ad profectiōnem comparāvissent, diem dīxērunt,³⁸ quā diē ad rīpam Rhodanī omnēs convenīrent.³⁹",
          footnoteNos: [38, 39],
        },
      ],
      wordsToRemember: [
        { latin: "multō", english: "much, by much" },
        { latin: "fluō, fluere, flūxī", english: "flow (cf. fluid)", type: "3, intr." },
        { latin: "Allobrogēs, Allobrogum", english: "the Allobroges", pronunciation: "ă lŏb'rō jēz" },
        { latin: "rīpa, ae", english: "bank (of a river)" },
      ],
      footnotes: [
        {
          no: 36,
          text:
            "…through in single file. An enemy could therefore easily block the pass (the Pas de l'Ecluse). … there was but one legion (4,000-6,000 men) in the province and the new governor, Julius Caesar, had not yet come up from Rome.",
          runsOnto: "continuation from f.25",
        },
        { no: 37, text: "Genava, ae, Geneva." },
        {
          no: 38,
          text:
            "dīcō, dīcere, dīxī, dictus, 3, tr., say, tell. When used with diēs, dīcō means set a day.",
        },
        {
          no: 39,
          text:
            "quā diē . . . convenīrent; relative characteristic clause, Gr. 633; diē is ablative of time, Gr. 920.",
          grammarRefs: ["633", "920"],
        },
      ],
      notes: [
        "English intro para (368,000 persons; danger of clashes) runs onto f.27.",
        "W-t-R line \"multō\" cites Gr. 771 (recorded in the story's grammarRefs).",
      ],
    },
    {
      folio: 27,
      image: "IMG_1164",
      heads: ["THE HELVETIANS ATTEMPT NEGOTIATIONS"],
      latin: [
        { text: "Ea rēs Caesarī nūntiāta est.⁴⁰", footnoteNos: [40] },
        {
          text:
            "Contendit ab urbe⁴¹ proficīscī et quam maximīs potuit itineribus in Galliam Ulteriōrem contendit.",
          lineNo: 65,
          footnoteNos: [41],
        },
        { text: "Ad Genavam⁴² pervēnit.⁴³", footnoteNos: [42, 43] },
        {
          text:
            "Prōvinciae tōtī quam maximum potuit mīlitum numerum imperāvit (erat omnīnō in Galliā Ulteriōre legiō ūna).⁴⁴",
          footnoteNos: [44],
        },
        {
          text: "Pontem quī ex Helvētiīs ad Genavam⁴² pertinēbat rescindī⁴⁵ jussit.",
          lineNo: 70,
          footnoteNos: [42, 45],
        },
        {
          text:
            "Helvētiī cum dē ējus adventū certiōrēs factī essent, lēgātōs, nōbilissimōs cīvitātis, ad eum mīsērunt.",
        },
        {
          text: "\"Sine ūllā injūriā,\" inquiunt, \"iter per prōvinciam faciēmus.",
        },
        { text: "Aliud iter habēmus nūllum.\"" },
      ],
      wordsToRemember: [{ latin: "inquiunt", english: "they say, they said" }],
      footnotes: [
        { no: 40, text: "This was about the middle of March, 58 B.C." },
        { no: 41, text: "Caesar had not yet taken over his governorship and was still at Rome." },
        { no: 42, text: "Genava, ae, Geneva." },
        {
          no: 43,
          text:
            "This was about a week after his departure from Rome. He is said to have covered ninety miles a day—no mean speed for those days.",
        },
        {
          no: 44,
          text:
            "The regulation strength of a legion was 6,000 men; its actual strength was frequently as low as 4,000.",
        },
        {
          no: 45,
          text:
            "rescindō, rescindere, rescidī, rescissus, 3, tr., cut away, break down, destroy.",
        },
      ],
      notes: ["The W-t-R head on this page is printed singular: WORD TO REMEMBER."],
    },
    {
      folio: 29,
      image: "IMG_1166",
      heads: ["CAESAR PLAYS FOR TIME", "CAESAR BUILDS A LINE OF DEFENSE"],
      latin: [
        { text: "Caesar hoc sē nōn concēdere dēbēre putābat." },
        {
          text:
            "Memoriā enim tenēbat Helvētiōs cōnsulem Rōmānum occīdisse exercitumque ējus pepulisse atque superāvisse.⁴⁶",
          lineNo: 75,
          footnoteNos: [46],
        },
        {
          text:
            "Itaque nōn existimābat Helvētiōs sine ūllā injūriā per prōvinciam iter factūrōs esse.",
        },
        {
          text:
            "Tamen, ut spatium intercēdere⁴⁷ possent dum⁴⁸ mīlitēs quōs imperāverat convenīrent, lēgātīs respondit sē dē hāc rē dēliberātūrum⁴⁹ esse.",
          lineNo: 80,
          footnoteNos: [47, 48, 49],
        },
        {
          text: "\"Revertite,\"⁵⁰ inquit, \"ad Īdūs Aprīlēs.\"⁵¹",
          footnoteNos: [50, 51],
        },
        {
          text:
            "Intereā, eā legiōne quam sēcum habēbat mīlitibusque⁵² quī ex prōvinciā convēnerant, ā lacū⁵³ Lemannō,⁵⁴ quī in flūmen Rhoda-",
          footnoteNos: [52, 53, 54],
          runsOnto: "f.30 (\"num fluit …\")",
        },
      ],
      wordsToRemember: [
        {
          latin: "concēdō, concēdere, concessī, concessus",
          english: "withdraw, yield, allow",
          type: "3, tr. and intr.",
        },
        { latin: "spatium, ī", english: "space, extent, interval" },
        { latin: "intereā", english: "meanwhile", type: "adv." },
      ],
      footnotes: [
        {
          no: 46,
          text:
            "In 107 B.C. one of the Helvetian tribes had defeated a Roman army and compelled the survivors to pass \"under the yoke.\" The \"yoke\" was erected by placing a javelin across two upright javelins. Passing under the yoke was a symbol of surrender.",
        },
        {
          no: 47,
          text: "intercēdō, intercēdere, intercessī, intercessum, 3, intr., intervene.",
        },
        { no: 48, text: "dum, conj., until; Gr. 567.", grammarRefs: ["567"] },
        { no: 49, text: "dēliberō, 1, intr., consider, deliberate." },
        { no: 50, text: "revertite: return; imperative plural." },
        {
          no: 51,
          text:
            "ad Īdūs Aprīlēs: on the Ides of April, that is, the 13th of April; by our calendar, the 9th.",
        },
        { no: 52, text: "eā legiōne . . . mīlitibusque; ablative of means, Gr. 774.", grammarRefs: ["774"] },
        { no: 53, text: "lacus, ūs, lake." },
        { no: 54, text: "Lemannus, ī, (the lake) of Geneva." },
      ],
    },
    {
      folio: 30,
      image: "IMG_1167",
      heads: ["CAESAR'S ANSWER", "THE HELVETIANS ATTEMPT A CROSSING"],
      latin: [
        {
          text:
            "num fluit, ad montem Jūram, quī fīnēs Sēquanōrum ab Helvētiīs dīvidit, mīlia⁵⁵ passuum ūndēvīgintī⁵⁶ mūrum fossamque perdūxit.⁵⁷",
          footnoteNos: [55, 56, 57],
          runsOnto: "carry-over from f.29",
        },
        {
          text:
            "Praesidia dispōsuit et castella mūnīvit quō facilius Helvētiōs prohibēre posset.",
          lineNo: 90,
        },
        {
          text:
            "Cum ea diēs quam cum lēgātīs cōnstituerat vēnisset et lēgātī ad eum revētissent, Caesar negāvit sē mōre populī Rōmānī ūllī posse iter per prōvinciam dare.",
        },
        {
          text: "\"Sī flūmen,\" inquit, \"trānsīre cōnābiminī, prohibēbō!\"",
        },
        {
          text:
            "Itaque Helvētiī flūmen Rhodanum trānsīre cōnātī sunt, sed operis mūnītiōne⁵⁸ et tēlīs repulsī sunt.",
          lineNo: 95,
          footnoteNos: [58],
        },
      ],
      wordsToRemember: [
        {
          latin: "perdūcō, perdūcere, perdūxī, perductus",
          english: "lead through, construct, influence, prolong",
          type: "3, tr.",
        },
        { latin: "castellum, ī", english: "fort" },
        {
          latin: "mōs, mōris",
          english: "manner, custom; mōre, according to (the) custom",
          gender: "m.",
        },
        { latin: "sī", english: "if", type: "conj." },
        { latin: "mūnītiō, mūnītiōnis", english: "fortification" },
      ],
      footnotes: [
        { no: 55, text: "mīlia; accusative of extent of space, Gr. 761.", grammarRefs: ["761"] },
        { no: 56, text: "ūndēvīgintī, nineteen." },
        {
          no: 57,
          text:
            "Caesar fortified the southern bank of the river for a distance of nineteen miles … The military advantages which Roman engineering gave the legions is evident in the construction of fortifications and in siege operations throughout the campaign in Gaul.",
        },
        { no: 58, text: "operis mūnītiōne: by the fortifications." },
      ],
      notes: [
        "OCR: \"revētissent\" printed as such on the photo (regular spelling would be revertissent — the printed type here reads revētissent/vētissent; print AS SEEN at capture, verify from photo).",
      ],
    },
    {
      folio: 31,
      image: "IMG_1168",
      heads: [
        "THE HELVETIANS TRY THE OTHER ROAD",
        "CAESAR LEARNS THE ENEMY'S PLANS",
        "CAESAR RAISES REINFORCEMENTS",
      ],
      latin: [
        { text: "Relinquēbātur ūna per Sēquanōs via." },
        {
          text: "Sēquanī, auctōritāte Haeduōrum inductī,⁵⁹ iter per fīnēs suōs Helvētiīs dedērunt.",
          footnoteNos: [59],
        },
        {
          text:
            "Sēquanī et Helvētiī obsidēs inter sē dedērunt: Sēquanī nē itinere Helvētiōs prohibērent, Helvētiī ut sine injūriā per eōrum fīnēs trānsīrent.",
          lineNo: 100,
        },
        {
          text:
            "Caesar certior factus est Helvētiōs cōnstituisse per agrum Sēquanōrum et Haeduōrum iter in Santonum⁶⁰ fīnēs facere.",
          footnoteNos: [60],
        },
        {
          text: "Santonēs⁶⁰ nōn longē ā Tolōsātium⁶¹ fīnibus absunt.",
          lineNo: 105,
          footnoteNos: [60, 61],
        },
        { text: "Haec cīvitās est in prōvinciā." },
        {
          text: "Itaque Caesar intellegēbat magnum perīculum prōvinciae futūrum esse.⁶²",
          footnoteNos: [62],
        },
        {
          text: "Hāc dē causā eī mūnītiōnī quam fēcerat Titum Labiēnum, lēgā-",
          runsOnto: "f.32 (\"tum, praefēcit\")",
        },
      ],
      wordsToRemember: [
        {
          latin: "Titus (ī) Labiēnus (ī)",
          english:
            "Titus Labienus, Caesar's most trusted lieutenant, a man of courage and sound military judgment.",
          pronunciation: "tī'tŭs lāb ī ē'nŭs",
        },
      ],
      footnotes: [
        {
          no: 59,
          text:
            "The Sequanians at first refused permission to the Helvetians, who then asked the Haedui to use their influence for them with the Sequanians.",
        },
        { no: 60, text: "Santonēs, Santonum, the Santones (săn'tō nēz)." },
        {
          no: 61,
          text:
            "Tolōsātēs, Tolōsātium, the Tolosates (tōl ó sā'tēz), the inhabitants of Tolosa (modern Toulouse).",
        },
        {
          no: 62,
          text:
            "There were no natural barriers between the lands of the Santones and the province. Raids could easily be made into Roman territory.",
        },
      ],
    },
    {
      folio: 32,
      image: "IMG_1169",
      latin: [
        {
          text: "tum, praefēcit; ipse in Italiam magnīs itineribus⁶³ contendit.",
          lineNo: 110,
          footnoteNos: [63],
          runsOnto: "carry-over from f.31 — sentence join \"lēgā-|tum, praefēcit\"",
        },
        {
          text: "In Italiā duās legiōnēs cōnscrīpsit, et trēs quae circum Aquilejam⁶⁴",
          footnoteNos: [64],
          runsOnto: "f.33 (\"hiemābant …\")",
        },
      ],
      wordsToRemember: [{ latin: "circum", english: "around", type: "prep. w. acc." }],
      footnotes: [
        {
          no: 63,
          text:
            "Magna itinera or maxima itinera were forced marches; i.e., more than the usual distance was covered daily. The average daily march was twelve to fifteen miles; a forced march would be about eighteen to twenty-five miles. …",
        },
        {
          no: 64,
          text:
            "Aquileja, ae, Aquileia (ăk wī lē'yă), a Roman town near modern Trieste. See map, page 22.",
        },
      ],
      notes: [
        "Illustration (British column, —Picture, Inc.): \"A British column here winds its way into hostile territory on India's northwest frontier much as Caesar's agmen wound through the hostile Alps to the relief of the Haedui. On the outposts of empire, when mechanized equipment cannot be used, the task of the foot soldier is ever the same.\"",
        "OCR: sentence join \"lēgā-|tum, praefēcit\" — the printed f.32 line begins mid-word \"tum,\" so the f.31/f.32 join reads \"lēgātum, praefēcit\" as printed (no visible \"suum\"); verify both photos at capture.",
      ],
    },
    {
      folio: 33,
      image: "IMG_1170",
      heads: ["HE FIGHTS HIS WAY THROUGH THE ALPS AND PENETRATES INTO NON-ROMAN TERRITORY"],
      latin: [
        {
          text:
            "hiemābant ex hībernīs dūxit et, quā proximum iter in Ulteriōrem Galliam per Alpēs erat, cum hīs quīnque⁶⁵ legiōnibus īre contendit.",
          footnoteNos: [65],
          runsOnto: "carry-over from f.32",
        },
        {
          text:
            "Ibi Ceutrōnēs⁶⁶ et aliī quī Alpēs incolēbant, itinere exercitum prohibēre cōnābantur.",
          lineNo: 115,
          footnoteNos: [66],
        },
      ],
      wordsToRemember: [
        { latin: "hiemō", english: "winter, spend the winter", type: "1, intr." },
        { latin: "quā", english: "where", type: "relative adv." },
        { latin: "Alpēs, Alpium", english: "the Alps" },
      ],
      footnotes: [
        { no: 65, text: "quīnque, five." },
        {
          no: 66,
          text:
            "Ceutrōnēs, Ceutrōnum, the Ceutrones (sū'trō nēz), a wild mountain tribe dwelling in the Alps.",
        },
      ],
      notes: [
        'Photo (Keystone View Co.): "Before the days of the jeep and the airplane the Alps were Italy\'s natural barrier to invasion, and yet across them Hannibal, Caesar, and Napoleon led victorious armies in history-making marches."',
      ],
    },
    {
      folio: 34,
      image: "IMG_1171",
      notes: [
        'Campaign map: "Route followed by the Helvetians after Caesar blocked their passage of the Rhone" (Arar/Rhodanus/Lacus Lemannus/Genava/Octodurus/Jura Mons) — Latin-free.',
      ],
    },
    {
      folio: 35,
      image: "IMG_1172",
      latin: [
        {
          text: "Hōs omnēs multīs proeliīs pepulit et in prōvinciam diē⁶⁷ septimō⁶⁸ pervēnit.",
          footnoteNos: [67, 68],
        },
        {
          text:
            "Inde in Allobrogum fīnēs, ab Allobrogibus in Segusiāvōs⁶⁹ exercitum dūxit.",
          footnoteNos: [69],
        },
        { text: "Hī sunt extrā prōvinciam trāns Rhodanum prīmī.", lineNo: 120 },
        {
          text:
            "Helvētiī jam per angustiās et fīnēs Sēquanōrum suās cōpiās trādūxerant, et in Haeduōrum fīnēs pervēnerant, eōrumque agrōs vastābant.",
        },
        { text: "Haeduī sē suaque ab eīs dēfendere nōn poterant." },
        {
          text: "Itaque lēgātōs ad Caesarem mīsērunt quī auxilium rogārent.",
          lineNo: 125,
        },
        { text: "Lēgātī, \"Amīcī populī Rōmānī,\" inquiunt, \"sumus." },
        {
          text:
            "Paene in cōnspectū vestrī exercitūs, agrī vastārī, līberī in servitūtem dūcī, oppida expugnārī nōn dēbent.",
        },
        {
          text:
            "Allobrogēs quoque, quī trāns Rhodanum agrōs habēbant, fugā sē ad Caesarem recēpērunt.",
          lineNo: 130,
        },
      ],
      wordsToRemember: [
        { latin: "inde", english: "thence, from that place, from there", type: "adv." },
        { latin: "extrā", english: "outside, beyond", type: "prep. w. acc." },
        { latin: "jam", english: "already, now", type: "adv." },
        { latin: "paene", english: "almost, nearly", type: "adv." },
        { latin: "cōnspectus, ūs", english: "sight" },
        { latin: "līberī, līberōrum", english: "children" },
        { latin: "servitūs, servitūtis", english: "slavery (cf. servitude)" },
      ],
      footnotes: [
        { no: 67, text: "diē; ablative of time when, Gr. 921.", grammarRefs: ["921"] },
        { no: 68, text: "septimus, a, um, seventh." },
        {
          no: 69,
          text:
            "Segusiāvī, Segusiāvōrum, the Segusiavi (sé gú shā'vī), a tribe friendly to the Romans, amīcī populī Rōmānī. Caesar now had six legions (perhaps 25,000 men) and some Gallic cavalry. The Helvetians could put about 92,000 fighting men in the field. Caesar led his reinforced army into non-Roman territory. By this action he proclaimed to the Gauls that, when Roman interests demanded it, he would follow a policy of armed interference.",
        },
      ],
    },
    {
      folio: 36,
      image: "IMG_1173",
      heads: ["A SURPRISE ATTACK"],
      latin: [
        {
          text:
            "Quibus rēbus adductus Caesar sociōs adjuvāre atque Helvētiōs vī prohibēre cōnstituit.",
        },
        {
          text:
            "Flūmen est Arar,⁷⁰ quod per fīnēs Haeduōrum et Sēquanōrum in Rhodanum fluit.",
          footnoteNos: [70],
        },
        { text: "Id flūmen Helvētiī trānsībant.", lineNo: 135 },
        {
          text:
            "Dē hāc rē per explōrātōrēs Caesar certior factus est trēs jam partēs cōpiārum Helvētiōs id flūmen trādūxisse; quārtam vērō partem reliquam esse.",
        },
        {
          text:
            "Dē tertiā vigiliā⁷¹ cum legiōnibus tribus ē castrīs profectus, ad eam partem pervēnit⁷² quae nōndum flūmen trānsierat.",
          lineNo: 140,
          footnoteNos: [71, 72],
        },
        { text: "Eōs impedītōs aggressus, magnam partem eōrum interfēcit." },
        {
          text: "Reliquī sē fugae mandāvērunt, atque in proximās silvās⁷³ abdidērunt.",
          footnoteNos: [73],
        },
      ],
      wordsToRemember: [
        {
          latin: "explōrātor, explōrātōris",
          english: "scout. The explōrātōrēs were mounted patrols.",
        },
        { latin: "quārtus, a, um", english: "fourth" },
        { latin: "vērō", english: "in truth, but, however", type: "adv." },
        {
          latin: "vigilia, ae",
          english:
            "watch. The Romans divided the time from sunset to sunrise into four 'watches.'",
        },
        { latin: "nōndum", english: "not yet", type: "adv." },
      ],
      footnotes: [
        { no: 70, text: "Arar, Araris, m., the Saone (sōn), a river." },
        {
          no: 71,
          text:
            "dē tertiā vigiliā: during the third watch (notice the meaning of dē in such phrases); i.e., after midnight.",
        },
        {
          no: 72,
          text:
            "Caesar was able to advance upon them so unexpectedly because his movements were masked by rising ground. Every great general—Hannibal, Caesar, Napoleon—has owed a great deal of his superiority to rapidity of movement … Those who had not yet crossed the river belonged to the Tigurine clan.",
        },
        {
          no: 73,
          text:
            "in . . . silvās; the accusative is used because the Helvetians hid themselves by fleeing; hence motion is implied in abdidērunt.",
        },
      ],
    },
    {
      folio: 37,
      image: "IMG_1174",
      heads: ["THE HELVETIANS PARLEY", "CAESAR TURNS ASIDE FOR SUPPLIES. THE ENEMY FOLLOWS"],
      latin: [
        {
          text:
            "Post hoc proelium, ut reliquās cōpiās Helvētiōrum cōnsequī posset, pontem in Ararī⁷⁴ fēcit, atque ita exercitum trādūxit.⁷⁵",
          lineNo: 145,
          footnoteNos: [74, 75],
        },
        {
          text:
            "Ā Bībractī,⁷⁶ oppidō Haeduōrum longē maximō, nōn amplius mīlibus passuum duodēvīgintī⁷⁷ aberat.",
          footnoteNos: [76, 77],
        },
        {
          text: "Itaque iter ab Helvētiīs āvertit, ac Bībracte⁷⁸ īre contendit.",
          footnoteNos: [78],
        },
      ],
      wordsToRemember: [
        { latin: "amplius", english: "more", type: "adv." },
        {
          latin: "āvertō, āvertere, āvertī, āversus",
          english: "turn away, turn aside",
          type: "3, tr.",
        },
      ],
      footnotes: [
        { no: 74, text: "Ararī; the ablative of Arar, Araris, m., the Saone." },
        {
          no: 75,
          text:
            "Caesar constructed a pontoon bridge and transported his entire force within twenty-four hours. The Helvetians had taken three weeks to cross.",
        },
        {
          no: 76,
          text:
            "Bībracte, Bībractis (abl. -e or -ī), n., Bibracte (bī brăc'tē), town of the Haeduans, situated on a hill now called Mont Beuvray.",
        },
        { no: 77, text: "duodēvīgintī, eighteen." },
        {
          no: 78,
          text:
            "Bībracte; accusative of place to which; prepositions are generally omitted with names of towns, Gr. 917.",
          grammarRefs: ["917"],
        },
      ],
      notes: [
        "English paras under THE HELVETIANS PARLEY (negotiations and threats met with a cold refusal; march followed by Caesar's army; grain failed — anti-Roman party among the Haeduans; supplies on the point of giving out; Bibracte, the main city and supply center of the Haeduans).",
      ],
    },
    {
      folio: 39,
      image: "IMG_1176",
      heads: ["CAESAR PREPARES TO FIGHT"],
      latin: [
        { text: "Ea rēs per fugitīvōs hostibus nūntiāta est." },
        {
          text:
            "Helvētiī, commūtātō cōnsiliō atque itinere conversō, nostrōs ā novissimō agmine īnsequī coepērunt.",
          lineNo: 150,
        },
        {
          text: "Hāc rē animadversā, Caesar cōpiās suās in proximum collem dūxit.",
        },
        { text: "Equitātum mīsit quī sustinēret hostium impetum." },
        {
          text:
            "Intereā ipse in colle mediō⁷⁹ triplicem aciem⁸⁰ instrūxit legiōnum quattuor veterānārum.",
          lineNo: 155,
          footnoteNos: [79, 80],
        },
        {
          text:
            "In summō jugō duās legiōnēs quās in Galliā Citeriōre nūper cōnscripserat et omnia auxilia collocāvit.",
        },
        { text: "Ita tōtum montem hominibus complēvit." },
      ],
      wordsToRemember: [
        { latin: "fugitīvus, ī", english: "runaway slave" },
        { latin: "commūtō", english: "change, alter", type: "1, tr." },
        {
          latin: "convertō, convertere, convertī, conversus",
          english: "turn around, wheel about, change",
          type: "3, tr.",
        },
        { latin: "ā novissimō agmine", english: "from the rear, in the rear" },
        { latin: "īnsequor, īnsequī, īnsecūtus sum", english: "pursue", type: "3, tr." },
        { latin: "triplex (gen. triplicis)", english: "triple" },
        { latin: "veterānus, a, um", english: "veteran" },
        { latin: "jugum, ī", english: "yoke, ridge" },
        {
          latin: "Gallia (ae) Citerior (Citeriōris)",
          english: "Hither Gaul, the region in Italy between the Po River and the Alps",
        },
      ],
      footnotes: [
        {
          no: 79,
          text: "in colle mediō: in the middle of the hill, i.e., halfway up the hill.",
        },
        {
          no: 80,
          text:
            "The legion was drawn up in three lines (triplicem aciem) by cohorts. Each line was eight men deep. When the men in front grew tired they stepped back to rest while a fresh rank came forward to take their place. This rotation of ranks enabled the Romans to maintain a vigorous front in the line.",
        },
      ],
      notes: [
        "W-t-R line \"triplex\" cites Gr. 81 (recorded in the story's grammarRefs).",
      ],
    },
    {
      folio: 41,
      image: "IMG_1178",
      heads: ["THE 'ZERO' HOUR"],
      latin: [
        {
          text:
            "Impedimenta sarcināsque in ūnum locum cōnferrī, et eum ab eīs quī in superiōre aciē erant mūnīrī jussit.⁸¹",
          lineNo: 160,
          footnoteNos: [81],
        },
        {
          text:
            "Helvētiī, cum omnibus suīs carrīs⁸² secūtī, impedimenta in ūnum locum contulērunt.",
          footnoteNos: [82],
        },
        {
          text:
            "Ipsī, cōnfertissimā⁸³ aciē, rējectō nostrō equitātū, phalange⁸⁴ factā, sub⁸⁵ prīmam nostram aciem successērunt.",
          lineNo: 165,
          footnoteNos: [83, 84, 85],
        },
      ],
      wordsToRemember: [
        {
          latin: "sarcina, ae",
          english:
            "pack (carried by the individual soldier). Each legionary carried on the march about forty-five to sixty pounds of arms and baggage.",
        },
        {
          latin: "succēdō, succēdere, successī, successum",
          english: "come up to, advance, am next to",
          type: "3, intr.",
        },
      ],
      footnotes: [
        {
          no: 81,
          text:
            "The execution of the movement by which Caesar prepared to receive the Helvetian attack occupied something like two hours.",
        },
        { no: 82, text: "carrus, ī, wagon, cart." },
        { no: 83, text: "cōnfertus, a, um, dense, compact." },
        {
          no: 84,
          text:
            "phalanx, phalangis, phalanx, a closed array formed by interlocking the shields in front and overhead.",
        },
        {
          no: 85,
          text:
            "sub; a preposition which here means up to and is used with the accusative because motion is expressed.",
        },
      ],
      notes: [
        "English para (Caesar's first pitched battle in Gaul … staff dismounted to encourage the men by sharing their struggle on foot).",
      ],
    },
    {
      folio: 43,
      image: "IMG_1180",
      heads: ["THE BATTLE BEGINS", "THE HELVETIAN REAR GUARD ARRIVES"],
      latin: [
        { text: "Caesar, cohortātus suōs, proelium commīsit." },
        {
          text:
            "Mīlitēs, ē locō superiōre pīlīs⁸⁶ missīs, facile hostium phalangem⁸⁷ perfrēgērunt.⁸⁸",
          footnoteNos: [86, 87, 88],
        },
        {
          text: "Eā perfrāctā,⁸⁸ gladiīs dēstrictīs,⁸⁹ in eōs impetum fēcērunt.",
          footnoteNos: [88, 89],
        },
        {
          text:
            "Gallī tandem vulneribus dēfessī et pedem referre et ad montem quī suberat⁹⁰ sē recipere coepērunt.",
          lineNo: 170,
          footnoteNos: [90],
        },
        {
          text:
            "Captō monte et succēdentibus nostrīs, Bojī⁹¹ et Tulingī,⁹² quī hominum mīlibus circiter quīndecim⁹³ agmen hostium claudēbant",
          footnoteNos: [91, 92, 93],
          runsOnto: "f.44 (\"et novissimīs praesidiō erant,⁹⁴ …\")",
        },
      ],
      wordsToRemember: [
        { latin: "tandem", english: "at last, at length, finally", type: "adv." },
        { latin: "dēfessus, a, um", english: "exhausted, wearied, worn out" },
        { latin: "circiter", english: "about", type: "adv." },
        { latin: "claudō, claudere, clausī, clausus", english: "shut, close", type: "3, tr." },
      ],
      footnotes: [
        {
          no: 86,
          text:
            "These javelins were seven feet long and had soft metal just behind the tips … Each legionary soldier had two pīla as part of his regular equipment for battle.",
        },
        { no: 87, text: "phalanx, phalangis, phalanx." },
        {
          no: 88,
          text: "perfringō, perfringere, perfrēgī, perfrāctus, 3, tr., break through.",
        },
        {
          no: 89,
          text: "dēstringō, dēstringere, dēstrīnxī, dēstrictus, 3, tr., unsheathe, draw.",
        },
        { no: 90, text: "subsum, subesse, subfuī, intr., am near." },
        {
          no: 91,
          text: "Bojī, Bojōrum, the Boiī (boi'ī), allies of the Helvetians; see line 51.",
        },
        {
          no: 92,
          text:
            "Tulingī, Tulingōrum, the Tulingī (tŭ lĭn'jī), allies of the Helvetians; see line 49.",
        },
        { no: 93, text: "quīndecim, fifteen." },
      ],
      notes: [
        "Printed parenthetical under THE BATTLE BEGINS: (It was now about one o'clock in the afternoon.)",
      ],
    },
    {
      folio: 44,
      image: "IMG_1181",
      heads: ["THE DECISION OF ARMS"],
      latin: [
        {
          text:
            "et novissimīs praesidiō erant,⁹⁴ ex itinere nostrōs ab latere apertō⁹⁵ aggressī circumvēnērunt.⁹⁶",
          lineNo: 175,
          footnoteNos: [94, 95, 96],
          runsOnto: "carry-over from f.43",
        },
        {
          text:
            "Hōc vīsō, Helvētiī quī in montem sē recēperant, proelium redintegrāre⁹⁷ coepērunt.",
          footnoteNos: [97],
        },
        {
          text:
            "Rōmānī signa bipertītō⁹⁸ intulērunt, prīma et secunda aciēs ut victīs resistere, tertia ut venientēs sustinēret.⁹⁹",
          footnoteNos: [98, 99],
        },
        {
          text: "Ita ancipitī proeliō diū atque ācriter pugnātum est.¹⁰⁰",
          lineNo: 180,
          footnoteNos: [100],
        },
        {
          text: "Tandem hostēs diūtius sustinēre nostrōrum impetūs nōn poterant.¹⁰¹",
          footnoteNos: [101],
        },
      ],
      wordsToRemember: [
        { latin: "latus, lateris", english: "side, flank", gender: "n." },
        {
          latin: "circumveniō, circumvenīre, circumvēnī, circumventus",
          english: "come around, surround, cut off, betray (circum, around + veniō)",
          type: "4, tr.",
        },
        { latin: "anceps (gen. ancipitis)", english: "with two sides, double" },
      ],
      footnotes: [
        {
          no: 94,
          text:
            "novissimīs praesidiō erant; the double dative, Gr. 731; lit., were for a guard to the rear.",
          grammarRefs: ["731"],
        },
        {
          no: 95,
          text:
            "ab latere apertō: on the exposed flank. The shield was worn on the left arm; hence the right side was exposed. Ab latere apertō is a technical term for on the right flank.",
        },
        {
          no: 96,
          text:
            "The Helvetians had attacked before the whole column (fifteen miles long) had come up. The Boii and Tulingi who formed the rear guard came onto the field only after the first repulse of the Helvetians. They were thus enabled to take the Romans on the flank and rear.",
        },
        { no: 97, text: "redintegrō, 1, tr., renew." },
        { no: 98, text: "bipertītō, adv., in two parts, in two divisions." },
        {
          no: 99,
          text:
            "The triplex aciēs proves its worth. Easily and without confusion the third and last line about-faces to meet the new danger from the Boii and Tulingi.",
        },
        { no: 100, text: "pugnātum est; Gr. 331-332.", grammarRefs: ["331-332"] },
        {
          no: 101,
          text:
            "The semibarbarous warriors of the Helvetians, though terrible in their opening mass attack, were no match for Caesar's trained men in steady and sustained fighting.",
        },
      ],
      notes: [
        "W-t-R line \"anceps\" cites Gr. 81 (recorded in the story's grammarRefs).",
      ],
    },
    {
      folio: 45,
      image: "IMG_1182",
      latin: [
        {
          text:
            "Itaque alterī¹⁰² sē in montem recēpērunt, alterī¹⁰² ad impedimenta et carrōs¹⁰³ suōs sē contulērunt.",
          lineNo: 185,
          footnoteNos: [102, 103],
        },
        {
          text: "Ad multam noctem¹⁰⁵ ad¹⁰⁶ impedimenta pugnātum est.",
          footnoteNos: [105, 106],
        },
      ],
      footnotes: [
        {
          no: 102,
          text:
            "alterī . . . alterī; Gr. 823. What are the proper names to which these words refer?",
          grammarRefs: ["823"],
        },
        { no: 103, text: "carrus, ī, wagon, cart." },
        {
          no: 104,
          text:
            "T. Rice Holmes, Caesar's Conquest of Gaul. London, Oxford University Press, 1931. p. 56.",
        },
        { no: 105, text: "ad multam noctem: far into the night." },
        { no: 106, text: "ad, at." },
      ],
      notes: [
        "V PHASE diagram, legend verbatim: \"H. The Helvetians retreating. A. The Helvetian column now in flight. R-R. The triplex aciēs. C. The carts and cattle of the Helvetians. During the late afternoon and night the Helvetians are in flight while a desperate struggle takes place at the baggage cache.\"",
        "English block quote (T. Rice Holmes, Caesar's Conquest of Gaul, 1931, p. 56 — fn 104) on the retreat: \"Before the sun went down, evil tidings must have reached the non-combatants … those only who have shared the rout and ruin of a beaten army can adequately realize.\"",
        "English para under FIGHTING CONTINUES AROUND THE BAGGAGE TRAIN (the carrī were used here much as the early settlers in the West used a circle of prairie schooners … could easily be set on fire).",
      ],
    },
    {
      folio: 46,
      image: "IMG_1183",
      heads: ["THE SURVIVORS FLEE", "HEAVY LOSSES DELAY PURSUIT"],
      latin: [
        {
          text:
            "Nam prō vallō¹⁰⁷ carrōs¹⁰⁸ objēcerant, et ē locō superiōre in nostrōs venientēs tēla conjiciēbant.",
          footnoteNos: [107, 108],
        },
        { text: "Diū in eō locō est pugnātum.", lineNo: 190 },
        { text: "Tandem impedimentīs castrīsque nostrī potītī sunt." },
        {
          text:
            "Ex eō proeliō circiter hominum mīlia centum trīgintā¹⁰⁹ superfuērunt atque per eam tōtam noctem fūgērunt.",
          footnoteNos: [109],
        },
        {
          text: "In fīnēs Lingonum¹¹⁰ diē quārtō¹¹¹ pervēnērunt.",
          footnoteNos: [110, 111],
        },
        {
          text:
            "Et propter vulnera mīlitum et propter sepultūram¹¹² occīsōrum, nostrī eōs sequī nōn poterant.",
          lineNo: 195,
          footnoteNos: [112],
        },
        { text: "Caesar ad Lingonēs¹¹⁰ nūntiōs mīsit.", footnoteNos: [110] },
        { text: "Eōs frūmentō aut aliā rē hostēs adjuvāre vetuit." },
      ],
      wordsToRemember: [
        {
          latin: "objiciō, objicere, objēcī, objectus",
          english: "throw in the way, place in front",
          type: "3, tr.",
        },
        {
          latin: "conjiciō, conjicere, conjēcī, conjectus",
          english: "hurl, throw, cast",
          type: "3, tr.",
        },
        {
          latin: "supersum, superesse, superfuī",
          english: "am over, remain, survive (super, over, above + sum)",
          type: "intr.",
        },
      ],
      footnotes: [
        { no: 107, text: "prō vallō: for a rampart, as a rampart." },
        { no: 108, text: "carrus, ī, wagon, cart." },
        { no: 109, text: "centum trīgintā, one hundred and thirty." },
        {
          no: 110,
          text:
            "Lingonēs, Lingonum, the Lingones (lĭn'gó nēz). The survivors of the battle fled northward; see map, page 22.",
        },
        {
          no: 111,
          text:
            "diē quārtō; Gr. 920. In such calculations the Romans, unlike ourselves, counted the day of the battle as the first day. This expression is therefore equivalent to the English in three days.",
          grammarRefs: ["920"],
        },
        {
          no: 112,
          text:
            "sepultūra, ae, burial. It is estimated that about 100,000 Helvetians perished in this battle. Apparently Caesar also suffered heavily since he delayed pursuit for three days.",
        },
      ],
    },
    {
      folio: 47,
      image: "IMG_1184",
      heads: ["THE HELVETIANS SURRENDER"],
      latin: [
        { text: "Post triduum ipse cum omnibus cōpiīs hostēs sequī coepit." },
        {
          text:
            "Helvētiī, omnium rērum inopiā¹¹³ adductī, lēgātōs dē dēditiōne ad eum mīsērunt.",
          lineNo: 200,
          footnoteNos: [113],
        },
        {
          text: "Quī cum ad eum in itinere convēnissent, ad pedēs sē prōjēcērunt",
          runsOnto: "f.48 (\"suppliciterque …\")",
        },
      ],
      wordsToRemember: [
        { latin: "triduum, ī", english: "three days" },
        {
          latin: "dēditiō, dēditiōnis",
          english:
            "surrender, capitulation. (Many nouns ending in -iō are formed on verb stems; cf. dēdō, surrender.)",
        },
        {
          latin: "prōjiciō, prōjicere, prōjēcī, prōjectus",
          english: "throw forward, cast",
          type: "3, tr.",
        },
      ],
      footnotes: [
        {
          no: 113,
          text:
            "The Helvetians had lost most of their supplies when their camp was captured, and Caesar had forbidden the Lingones to help them in any way.",
        },
      ],
      notes: [
        'Photo plate head "ACIES ROMANA" (—Black Star): "In this picture a Roman army is shown advancing into battle. The scene of the battle is laid in northern Africa, where elephants were used much as a modern army uses tanks. Roman legions fought in many different lands, always making full use of whatever instruments of war the country provided."',
      ],
    },
    {
      folio: 48,
      image: "IMG_1185",
      heads: ["AN ATTEMPTED ESCAPE"],
      latin: [
        {
          text: "suppliciterque¹¹⁴ locūtī flentēs¹¹⁵ pācem petīvērunt.",
          footnoteNos: [114, 115],
          runsOnto: "carry-over from f.47",
        },
        { text: "Eōs Caesar suum adventum exspectāre jussit." },
        {
          text: "Eō cum Caesar pervēnisset, obsidēs, arma, servōs poposcit.",
          lineNo: 205,
        },
        {
          text:
            "Intereā circiter hominum mīlia sex,¹¹⁶ sīve¹¹⁷ timōre perterritī, sīve¹¹⁷ spē salūtis inductī, prīmā nocte ē castrīs Helvētiōrum ēgressī, ad Rhēnum fīnēsque Germānōrum contendērunt.",
          footnoteNos: [116, 117],
        },
        {
          text:
            "Caesar, cum dē hāc rē certior factus esset, imperāvit¹¹⁸ eīs quōrum per fīnēs ierant ut illōs redūcerent.",
          lineNo: 210,
          footnoteNos: [118],
        },
        { text: "Eōs reductōs in numerō hostium habuit.¹¹⁹", footnoteNos: [119] },
        {
          text:
            "Reliquōs omnēs, obsidibus, armīs, perfugīs trāditīs, in dēditiōnem accēpit.",
        },
        {
          text: "Helvētiōs, Tulingōs,¹²⁰ Latobrīgōs¹²¹ in fīnēs suōs revertī jussit.",
          footnoteNos: [120, 121],
        },
      ],
      wordsToRemember: [
        { latin: "eō", english: "thither, to that place, there", type: "adv." },
        { latin: "poscō, poscere, poposcī", english: "ask, demand", type: "3, tr." },
        {
          latin: "perterreō, perterrēre, perterruī, perterritus",
          english:
            "terrify greatly, frighten thoroughly. (Per, in compound words, often merely strengthens the meaning. Thus perterreō is a stronger form for terreō.)",
          type: "2, tr.",
        },
        { latin: "perfuga, ae", english: "deserter (cf. fuga)" },
      ],
      footnotes: [
        { no: 114, text: "suppliciter, adv., humbly." },
        { no: 115, text: "fleō, flēre, flēvī, flētum, 2, intr., weep, lament." },
        { no: 116, text: "sex, six." },
        { no: 117, text: "sīve . . . sīve: either . . . or." },
        {
          no: 118,
          text:
            "imperāvit . . . ut . . . redūcerent; the ut-clause is a noun clause used as the object of imperō. Translate by the English infinitive. See Gr. 639.",
          grammarRefs: ["639"],
        },
        {
          no: 119,
          text:
            "Habuit here means considered. Caesar executed the fugitives since they had violated their agreement of surrender.",
        },
        { no: 120, text: "Tulingī, Tulingōrum, the Tulingī (tŭ lĭn'jī)." },
        { no: 121, text: "Latobrīgī, Latobrīgōrum, the Latobrigī (lā töb'rī jī)." },
      ],
    },
    {
      folio: 49,
      image: "IMG_1186",
      heads: ["PEACE"],
      latin: [
        {
          text: "Eīs imperāvit ut¹²² oppida quae incendērant restituerent.¹²³",
          lineNo: 215,
          footnoteNos: [122, 123],
        },
        {
          text:
            "Bellō Helvētiōrum cōnfectō, tōtīus ferē Galliae lēgātī, princīpēs cīvitātum, ad Caesarem convēnērunt ut eī grātulārentur.¹²⁴",
          footnoteNos: [124],
        },
      ],
      footnotes: [
        { no: 122, text: "imperāvit ut . . . restituerent; Gr. 639.", grammarRefs: ["639"] },
        {
          no: 123,
          text: "restituō, restituere, restituī, restitūtus, 3, tr., set up again, rebuild, renew.",
        },
        { no: 124, text: "grātulor, 1, intr.; w. dat., congratulate." },
      ],
      notes: [
        'Feature box SOCIETAS TELEGRAPHICA ROMANA — masthead seals "UBIQUE S·T·R" / "SEMPER S·T·R", motto "Ubicumque arma Romana…", body lines "ROMAM AD SENATUM POPULUMQUE ROMANUM / VENI, VIDI, VICI / CAESAR", footer band "ROMAE - ATHENIS - IN OMNIBUS FERE PROVINCIIS - RHODI - ROMAE"; English caption: "Reports of Caesar\'s victory … The words of this \'telegraphic\' report were used by Caesar to send news of his victory to Rome after he had conquered the king of Pontus in a campaign lasting only five days."',
        "English para under PEACE (victory strengthened the pro-Roman parties; Gallic nations cultivate the victorious foreigner; glad the Helvetians had not obtained a footing in western Gaul).",
      ],
    },
    {
      folio: 24,
      image: "IMG_1161",
      notes: [
        'Illustration "THE HELVETIANS FORCE ORGETORIX TO PLEAD HIS CAUSE IN CHAINS" — Latin-free.',
      ],
    },
    {
      folio: 28,
      image: "IMG_1165",
      notes: ["Pont du Gard photo plate — Latin-free."],
    },
    {
      folio: 38,
      image: "IMG_1175",
      notes: ['Illustration "HISTORIC GATEWAY" (Ewing Galloway) — Latin-free.'],
    },
    {
      folio: 40,
      image: "IMG_1177",
      notes: [
        'Illustration "EXHIBITS IN WORLD-OLD ARMAMENT RACE" (A. Ballista, B. Catapulta, C. Modern Heavy Gun) — Latin-free.',
      ],
    },
    {
      folio: 42,
      image: "IMG_1179",
      notes: [
        'Diagram page "CAESAR\'S FIRST BATTLE IN GAUL" (I–IV PHASE + legend) — Latin-free.',
      ],
    },
    {
      folio: 50,
      image: "IMG_1187",
      notes: [
        "Map: Gallia Transalpina/Cisalpina, Germania, Britannia — Latin-free.",
      ],
    },
  ],
  grammarRefs: STORY_1_GRAMMAR_REFS,
  lineCensus:
    "marginal line numbers run 5→215; continuous 5–215 with no gaps observed (photo-read 2026-10-28).",
  specs: [
    {
      id: "sy-s1-vocab",
      kind: "vocab-recall",
      vocabScope: { sectionIds: ["part2-story-1-helvetii"], lemmas: STORY_1_VOCAB_LEMMAS },
      provenance: { book: "latin2", folio: 19 },
    },
    {
      id: "sy-s1-translate-l2e",
      kind: "translate-l2e",
      vocabScope: { sectionIds: ["part2-story-1-helvetii"] },
      params: { frameId: "sy-s1-lines-5-215" },
      provenance: { book: "latin2", folio: 19 },
    },
    {
      id: "sy-s1-parse",
      kind: "parse",
      vocabScope: { sectionIds: ["part2-story-1-helvetii"] },
      provenance: { book: "latin2", folio: 19 },
    },
    ...STORY_1_GRAMMAR_REFS.map((gr) => ({
      id: `sy-s1-gr${gr.replace(/\./g, "-")}`,
      kind: "constructions-recall" as const,
      grammarRef: gr,
      vocabScope: { sectionIds: ["part2-story-1-helvetii"] },
      provenance: { book: "latin2" as const, folio: 17 },
    })),
  ],
};

/** Story 2's §-refs as printed (fn cites, deduped). */
const STORY_2_GRAMMAR_REFS = ["922"];

/** Story 2's footnote-glossed headwords (no W-t-R block in this story). */
const STORY_2_VOCAB_LEMMAS = ["Arvernī", "Ariovistus", "Suebī", "aestās"];

// ── Story 2 — 2. THE GERMAN PERIL (f.51–54) ──────────────────────────────

const STORY_2: Latin2Story = {
  sectionId: "part2-story-2-german-peril",
  title: "2. THE GERMAN PERIL",
  folioRange: [51, 54],
  pages: [
    {
      folio: 51,
      image: "IMG_1188",
      heads: ["2. THE GERMAN PERIL"],
      latin: [
        {
          text:
            "Bellō Helvētiōrum cōnfectō, princīpēs cīvitātum ad Caesarem convēnērunt ut cum eō dē commūnī Gallōrum salūte agerent. Haec ostendēbant. Haeduī et Arvernī¹ inter sē dē imperiō tōtius Galliae diū contendēbant. Arvernī,¹ cum Haeduōs superāre nōn potuissent, Germānōs in Galliam vocāvērunt ut per eōs imperium tōtius Galliae obtinērent. Cum eīs Haeduī saepe armīs contendērunt sed pulsī atque superātī sunt. Germānī autem, rēge Ariovistō,² in Galliā mānsērunt, magnā agrī Sēquanōrum parte occupātā, aliōsque Germānōs trāns Rhēnum vocāvērunt. Ariovistus² homō barbarus erat; ejus imperia Gallī diūtius sustinēre nōn poterant. Hīs dictīs, ā Caesare tandem et ā populō Rōmānō auxilium rogāvērunt, nam aliam spem habēbant nūllam.",
          marginalLines: [5, 10],
          footnoteNos: [1, 2],
        },
      ],
      footnotes: [
        {
          no: 1,
          text: "Arvernī, Arvernōrum, the Arvernī (ăr vûr'nī), a tribe of central Gaul.",
        },
        {
          no: 2,
          text: "Ariovistus, ī, Ariovistus (ăr ī ó vĭs'tŭs), a German king.",
        },
      ],
      notes: [
        "This story's Latin is set in RUNNING PARAGRAPHS (indented blocks with margin numbers at intervals), not line-per-sentence like Story 1.",
        "No WORDS TO REMEMBER blocks in this story — all glosses live in superscript footnotes below each Latin block.",
        "English paras (Ariovistus's scornful speech close; \"The challenge of the German king was not an empty gesture … hardened fighters.\") run onto f.52.",
      ],
    },
    {
      folio: 52,
      image: "IMG_1189",
      heads: [
        "THE BATTLE WITH THE GERMANS",
        "DISASTROUS RETREAT OF THE SUEBI",
        "CAESAR'S PREPARATIONS FOR THE WINTER OF 58 B.C.",
      ],
      latin: [
        {
          text:
            "Tamen Caesar cōnstituit cum Germānīs dē Galliae imperiō armīs contendere. In agrōs quōs Germānī occupāverant exercitum celeriter dūxit ibique cum eīs proelium commīsit. Diū ac fortiter pugnātum est. Tandem Germānī, pulsī ac perterritī, in fugam sē dedērunt. Eōrum nōn multī ad flūmen Rhēnum pervēnērunt; flūmen trānsīre contendērunt atque ita sibi salūtem repperērunt. In hīs fuit Ariovistus. Reliquōs omnēs cōnsecūtī equitēs nostrī interfēcērunt. Ita tandem victī sunt Germānī.",
          marginalLines: [15, 20],
        },
        {
          text:
            "Hōc proeliō trāns Rhēnum nūntiātō, Suebī,³ quī ad rīpās Rhēnī vēnerant, in fīnēs suōs revertī coepērunt. Cum eī quī proximī Rhēnō incolunt Suebōs³ perterritōs esse intellexissent, īnsecūtī magnum ex eīs numerum occīdērunt.",
          footnoteNos: [3],
        },
        {
          text:
            "Caesar, ūnā aestāte⁴ duōbus maximīs bellīs cōnfectīs, in hīberna in Sēquanōs exercitum dūxit. Hībernīs Labiēnum praefēcit. Ipse in Citeriōrem Galliam profectus est.",
          marginalLines: [25],
          footnoteNos: [4],
        },
      ],
      footnotes: [
        {
          no: 3,
          text: "Suebī, Suebōrum, the Suebi (swē'bī), a powerful German tribe.",
        },
        {
          no: 4,
          text: "aestās, aestātīs, summer; ūnā aestāte; ablative of time within which, Gr. 922.",
          grammarRefs: ["922"],
        },
      ],
    },
    {
      folio: 53,
      image: "IMG_1190",
      heads: ["RESULT OF THE WAR"],
      notes: [
        "English only: \"Thus, by expelling the Germans Caesar had effectively brought the whole of Gaul within the Roman sphere of influence and had accepted the Rhine as the natural boundary of the future province of Gaul. Henceforth he was committed to the protection of this frontier; any German aggression west of the Rhine must be considered as an act hostile to Roman power and interest.\" Rest of page blank (faint show-through). Story 2 END at f.53 (text 51–53).",
      ],
    },
    {
      folio: 54,
      image: "IMG_1191",
      notes: ['Portrait illus "TITUS LABIENUS" (Paramount Pictures) — Latin-free.'],
    },
  ],
  grammarRefs: STORY_2_GRAMMAR_REFS,
  lineCensus:
    "running paragraphs with margin numbers 5/10/15/20/25 at intervals; line numbering restarts at 5 per story (photo-read 2026-10-28).",
  specs: [
    {
      id: "sy-s2-vocab",
      kind: "vocab-recall",
      vocabScope: { sectionIds: ["part2-story-2-german-peril"], lemmas: STORY_2_VOCAB_LEMMAS },
      provenance: { book: "latin2", folio: 51 },
    },
    {
      id: "sy-s2-translate-l2e",
      kind: "translate-l2e",
      vocabScope: { sectionIds: ["part2-story-2-german-peril"] },
      params: { frameId: "sy-s2-blocks" },
      provenance: { book: "latin2", folio: 51 },
    },
    ...STORY_2_GRAMMAR_REFS.map((gr) => ({
      id: `sy-s2-gr${gr.replace(/\./g, "-")}`,
      kind: "constructions-recall" as const,
      grammarRef: gr,
      vocabScope: { sectionIds: ["part2-story-2-german-peril"] },
      provenance: { book: "latin2" as const, folio: 52 },
    })),
  ],
};

/** Story 3's §-refs as printed (fn cites, deduped). */
const STORY_3_GRAMMAR_REFS = ["637", "639", "665", "695"];

/** Story 3's footnote-glossed headwords (no W-t-R block in this story). */
const STORY_3_VOCAB_LEMMAS = [
  "aestās",
  "Quīntus Pedius",
  "prīmum",
  "pābulum",
  "Senonēs",
  "rēs frūmentāria",
  "Rēmī",
  "cīs",
  "īnsidiae",
  "moror",
  "occāsus",
  "sōl",
  "altitūdō",
  "praemittō",
  "sex",
  "expeditus",
  "trānsgredior",
  "rūrsus",
];

// ── Story 3 — 3. CONSPIRACY AMONG THE BELGIANS (f.55–67) ─────────────────

const STORY_3: Latin2Story = {
  sectionId: "part2-story-3-belgians",
  title: "3. CONSPIRACY AMONG THE BELGIANS",
  folioRange: [55, 67],
  pages: [
    {
      folio: 55,
      image: "IMG_1192",
      heads: ["3. CONSPIRACY AMONG THE BELGIANS", "CAESAR LEARNS OF THE CONSPIRACY", "CAESAR'S COUNTERMEASURES"],
      latin: [
        {
          text:
            "Caesar, cum in Citeriōre Galliā esset, nuntiīs litterīsque certior factus est omnēs Belgās contrā populum Rōmānum conjūrāre obsidēsque inter sē dare. Belgae, quī tertiam Galliae partem incolunt, omnium Gallōrum fortissimī sunt atque lībertātis glōriaeque cupidissimī. Arbitrābantur, omnī pācātā Galliā, exercitum Rōmānum ad sē ventūrum esse. Itaque bellum contrā populum Rōmānum parābant ut in eā lībertāte quam ā mājōribus accēperant manērent.",
          marginalLines: [5],
        },
        {
          text:
            "Hīs litterīs nuntiīsque commōtus Caesar duās legiōnēs in Citeriōre Galliā novās cōnscrīpsit, et, initā aestāte,¹ Quīntum Pedium,² lēgātum, mīsit quī eās in Galliam Ulteriōrem dūceret.",
          marginalLines: [10],
          footnoteNos: [1, 2],
        },
      ],
      footnotes: [
        { no: 1, text: "aestās, aestātīs, summer." },
        { no: 2, text: "Quīntus (ī) Pedius (ī), Quintus Pedius, a lieutenant in Caesar's army." },
      ],
      notes: [
        'English intro paras (legions wintered at Vesontio under Labienus; anti-Roman feeling mounting among the warlike Belgians; "the undefeated Belgians were free men and would remain free!").',
      ],
    },
    {
      folio: 56,
      image: "IMG_1193",
      heads: ["THE REMI SUBMIT", "CAESAR'S DIPLOMACY"],
      latin: [
        {
          text:
            "Ipse, cum prīmum³ pābulī⁴ cōpia esse coepisset, ad exercitum contendit. Imperāvit Senonibus⁵ reliquīsque Gallīs quī fīnitimī Belgīs erant ut ea quae apud Belgās gererentur cognōscerent⁶ sēque dē hīs rēbus certiōrem facerent.⁶ Hī omnēs nuntiāvērunt cōpiās cōgī et exercitum in ūnum locum convenīre. Itaque ipse ad eōs profectus est. Rē frūmentāriā⁷ comparātā, ad fīnēs Belgārum celeriter pervēnit.⁸",
          marginalLines: [15],
          footnoteNos: [3, 4, 5, 6, 7, 8],
        },
        {
          text:
            "Eō cum vēnisset, Rēmī,⁹ quī proximi Galliae ex Belgīs sunt, ad eum lēgātōs, nōbilissimōs cīvitātis, mīsērunt quī dīcerent sē parātōs esse et obsidēs dare et oppidīs recipere et frūmentō aliīsque rēbus adjuvāre neque sē cum reliquīs Belgīs contrā populum Rōmānum conjūrāvisse.",
          marginalLines: [20],
          footnoteNos: [9],
        },
      ],
      footnotes: [
        { no: 3, text: "prīmum, adv., first." },
        { no: 4, text: "pābulum, ī, fodder." },
        { no: 5, text: "Senonēs, Senonum, the Senones (sē nó'nēz), a tribe in central Gaul." },
        {
          no: 6,
          text: "ut . . . cognōscerent . . . facerent; noun clauses after imperāvit, Gr. 637, 639.",
          grammarRefs: ["637", "639"],
        },
        { no: 7, text: "rēs (rei) frūmentāria (ae), supply of provisions." },
        {
          no: 8,
          text:
            "Caesar was maintaining his mastery over a hostile country by small and separated garrisons … every stirring of revolt had to be crushed instantly.",
        },
        { no: 9, text: "Rēmī, Rēmōrum, the Remi (rē'mī), a Belgic tribe." },
      ],
      notes: [
        "English under CAESAR'S DIPLOMACY (the Remi a Belgic tribe under Suessiones overlordship; divide enemies by favoring the Remi … valuable allies) runs onto f.57.",
      ],
    },
    {
      folio: 57,
      image: "IMG_1194",
      heads: ["THE REPORT OF THE REMI", "CAESAR'S PLAN"],
      latin: [
        {
          text:
            "Rēmī nuntiāvērunt omnēs Belgās in armīs esse et Germānōs quī cīs¹⁰ Rhēnum incolant¹¹ sē cum hīs conjūnxisse. Cum ab eīs quaereret quae quantaeque cīvitātēs in armīs essent, haec reperiēbat:",
          marginalLines: [25],
          footnoteNos: [10, 11],
        },
      ],
      footnotes: [
        { no: 10, text: "cīs, prep. w. acc., this side of." },
        {
          no: 11,
          text: "incolant; subjunctive in a subordinate clause in indirect discourse, Gr. 665.",
          grammarRefs: ["665"],
        },
      ],
      notes: [
        'Illustration head "THE REMI SEND ENVOYS TO CAESAR" (drawing). English carry-over: "…manipulation of the internal factions of Gaul was, of course, an essential part of Caesar\'s diplomatic strategy. Through it he established, in most of the important tribes, a pro-Roman \'fifth column.\'"',
        "English (the leading tribes in the conspiracy were the Suessiones, the Bellovaci, the Nervii, and several German tribes living in the eastern part of Belgium along the Rhine; together they could put in the field more than 200,000 fighting men and thus outnumber Caesar four to one).",
        "English under CAESAR'S PLAN runs onto f.58 (\"But these enemies, though united in the single purpose of opposing the Roman power, were yet rent by internal jealousies and lacked the cohesion of a well-trained army. The Belgians, like all\").",
      ],
    },
    {
      folio: 58,
      image: "IMG_1195",
      heads: ["CAESAR'S FIRST OFFENSIVE STROKE", "THE COALITION ARMY DISPERSSES"],
      notes: [
        "English only — carry-over (Gauls' sudden enthusiasms vs Roman tenacity; defection of the Remi; instructed the Haeduans to invade the Bellovaci lands; strong line of communications through the Remi; fortified camp).",
        "CAESAR'S FIRST OFFENSIVE STROKE (archers and slingers cut down the Belgians fording a river); THE COALITION ARMY DISPERSSES (supplies out; Bellovaci clamor for home; night departure in disorder — exactly what Caesar had waited for; acted with extreme caution). No Latin.",
      ],
    },
    {
      folio: 59,
      image: "IMG_1196",
      heads: ["CAESAR ACTS", "CONQUEST OF THE SUESSIONES", "SURRENDER OF THE BELLOVACI AND AMBIANI"],
      latin: [
        {
          text:
            "Hāc rē nūntiātā, Caesar, īnsidiās¹² veritus, exercitum equitātumque castrīs continuit. Prīmā lūce, rē ab explōrātōribus cōnfīrmātā, omnem equitātum mīsit quī novissimum hostium agmen morārētur.¹³ Titum Labiēnum cum legiōnibus tribus eōs sequī jussit. Hī, novissimōs aggressī et multa mīlia passuum secūtī,¹⁴ magnum numerum eōrum fūgientium sine ūllō perīculō interfēcērunt. Usque ad occāsum¹⁵ sōlis¹⁶ secūtī, tandem in castra sē recēpērunt.",
          marginalLines: [30, 35],
          footnoteNos: [12, 13, 14, 15, 16],
        },
      ],
      footnotes: [
        { no: 12, text: "īnsidiae, īnsidiārum, ambush, trick." },
        { no: 13, text: "moror, 1, tr., delay." },
        {
          no: 14,
          text:
            "Caesar's cavalry was most effective against a foe in flight. This was the common and most important use of the mounted arm.",
        },
        { no: 15, text: "occāsus, ūs, setting." },
        { no: 16, text: "sōl, sōlis, m., sun." },
      ],
      notes: [
        "English under CONQUEST OF THE SUESSIONES (forced march to Noviodunum; siege-works; Suessiones overawed, surrendered) and SURRENDER OF THE BELLOVACI AND AMBIANI (Bratuspantium; Samarobriva; usual political clemency at the request of the Haeduans).",
      ],
    },
    {
      folio: 60,
      image: "IMG_1197",
      notes: [
        'Illustration "ROMAN ROAD ENGINEERING" (Istituto Nazionale Luce); vertical caption names the Appian Way, Via Flaminia, Appius Claudius, roads in East Africa by construction program. Folio-map row only (not re-read this session). No Latin.',
      ],
    },
    {
      folio: 61,
      image: "IMG_1198",
      heads: ["THE NERVII", "CAESAR INVADES THE TERRITORY OF THE NERVII", "THE PLAN OF THE NERVII"],
      notes: [
        'English only — top: "He then disarmed the garrisons of their towns and exacted hostages." THE NERVII (rude warriors, no traders, no wine; scorn of proud warriors for the weak; resistance to the last man); CAESAR INVADES THE TERRITORY OF THE NERVII (Sambre ten miles away; Viromandui, Atrebates joined; Aduatuci marching from the east; camp site on left bank); THE PLAN OF THE NERVII (escaped prisoners; baggage-train separation; hedge-bounded lands; camp site sloped to the river). No Latin.',
      ],
    },
    {
      folio: 62,
      image: "IMG_1199",
      notes: [
        'Map "THE BATTLE WITH THE NERVII" (Sabis, legions 9th–14th, Belgian Camp; scale bar 0 ¼ ½ ¾ 1 Mile — edge visible in f.63 read). Folio-map row only (not re-read this session). No Latin text.',
      ],
    },
    {
      folio: 63,
      image: "IMG_1200",
      heads: ["CAESAR REACHES THE RIVER", "THE ATTACK"],
      latin: [
        {
          text:
            "In eīs silvīs hostēs sē continēbant; in apertō locō nōn multī equitēs vidēbantur. Flūminis erat altitūdō¹⁷ pedum circiter trium.¹⁸",
          footnoteNos: [17, 18],
          runsOnto: "carry-over — the Latin resumes from f.59 across the Latin-free f.60–62 (photo-read [carry-over])",
        },
        {
          text:
            "Praemissō¹⁹ equitātū, Caesar cum omnibus cōpiīs celeriter sequēbātur. Ratiō autem agminis alia erat quam Belgae Nerviīs nuntiāverant. Nam, quod hostibus appropinquābat, Caesar sex²⁰ legiōnēs expeditās²¹ dūcēbat; post eās tōtius exercitūs impedimenta collocāverat; inde duae legiōnēs quae nūper cōnscriptae erant tōtum agmen claudēbant. Equitēs nostrī, flūmen trānsgressī,²² cum hostium equitātū proelium commīsērunt. Illī sē in silvās ad suōs recipiēbant, atque rūrsus²³ ex silvīs in nostrōs equitēs impetum faciēbant.",
          marginalLines: [40, 45],
          footnoteNos: [19, 20, 21, 22, 23],
        },
      ],
      footnotes: [
        { no: 17, text: "altitūdō, altitūdinis, depth." },
        { no: 18, text: "pedum . . . trium; descriptive genitive, Gr. 695.", grammarRefs: ["695"] },
        { no: 19, text: "praemittō, praemittere, praemīsī, praemissus, 3, tr., send ahead." },
        { no: 20, text: "sex, six." },
        { no: 21, text: "expeditus, a, um, unimpeded, ready for action." },
        { no: 22, text: "trānsgredior, trānsgredī, trānsgressus sum, 3, tr., cross, cross over." },
        { no: 23, text: "rūrsus, adv., again." },
      ],
      notes: [
        "English (meanwhile the legionaries were dispersed … The Nervii, concealed in the forest opposite, had made this the signal for attack).",
        'THE ATTACK — English block quote begins ("Suddenly they darted forth from the wood … hardly ten minutes for prep- [runs onto f.64]").',
      ],
    },
    {
      folio: 64,
      image: "IMG_1201",
      notes: [
        "English only — Holmes battle-narrative continuation (\"…aration. The Romans flung aside their tools … 10th,—his favourite legion … 'Hurling their javelins … the 12th and 7th—on the right. The left and front of the camp were ex-\"). Drawing \"CAESAR PUSH[ES…]\" at page edge. No Latin.",
      ],
    },
    {
      folio: 65,
      image: "IMG_1202",
      notes: [
        'Illustration "CAESAR PUSHES HIS WAY TO THE FRONT". English continuation ("…posed; . . . and the Nervii, compacted in one mighty column … rode off homewards to announce Caesar\'s defeat. / \'Caesar saw it all … he called to his centurions by name:\'"). No Latin.',
      ],
    },
    {
      folio: 66,
      image: "IMG_1203",
      heads: ["THE FATE OF THE ADUATUCI"],
      footnotes: [
        {
          no: 24,
          text: "T. Rice Holmes, Caesar's Conquest of Gaul. London, Oxford University Press, 1931. pp. 77-80.",
        },
      ],
      notes: [
        "English close of the Holmes quote (\"he told the men to open up their ranks … and all was still. / 'So ended this wild fight,—a soldiers' battle, but withal the battle of a great man. Within an hour it was over, fought and wellnigh lost and won.'\"²⁴).",
        "THE FATE OF THE ADUATUCI begins (stronghold on the Meuse; brief surrender; \"but during the next night they\" — runs onto f.67). No Latin.",
      ],
    },
    {
      folio: 67,
      image: "IMG_1204",
      notes: [
        'English close — carry-over ("violated their pledge and treacherously attacked the Romans. But Caesar was prepared for treachery. They were decisively defeated. To them, therefore, Caesar showed no mercy—fifty-three thousand of them, men, women, and children, were sold into slavery. Thus, disastrously, ended the Belgian conspiracy."). Rest of page blank (faint show-through). Story 3 END (55–67).',
      ],
    },
  ],
  grammarRefs: STORY_3_GRAMMAR_REFS,
  lineCensus:
    "running paragraphs with margin numbers 5–45 at intervals; line numbering restarts at 5 per story (photo-read 2026-10-28).",
  specs: [
    {
      id: "sy-s3-vocab",
      kind: "vocab-recall",
      vocabScope: { sectionIds: ["part2-story-3-belgians"], lemmas: STORY_3_VOCAB_LEMMAS },
      provenance: { book: "latin2", folio: 55 },
    },
    {
      id: "sy-s3-translate-l2e",
      kind: "translate-l2e",
      vocabScope: { sectionIds: ["part2-story-3-belgians"] },
      params: { frameId: "sy-s3-blocks" },
      provenance: { book: "latin2", folio: 55 },
    },
    {
      id: "sy-s3-gr637",
      kind: "constructions-recall",
      grammarRef: "637",
      vocabScope: { sectionIds: ["part2-story-3-belgians"] },
      provenance: { book: "latin2", folio: 56 },
    },
    {
      id: "sy-s3-gr639",
      kind: "constructions-recall",
      grammarRef: "639",
      vocabScope: { sectionIds: ["part2-story-3-belgians"] },
      provenance: { book: "latin2", folio: 56 },
    },
    {
      id: "sy-s3-gr665",
      kind: "constructions-recall",
      grammarRef: "665",
      vocabScope: { sectionIds: ["part2-story-3-belgians"] },
      provenance: { book: "latin2", folio: 57 },
    },
    {
      id: "sy-s3-gr695",
      kind: "constructions-recall",
      grammarRef: "695",
      vocabScope: { sectionIds: ["part2-story-3-belgians"] },
      provenance: { book: "latin2", folio: 63 },
    },
  ],
};

/** Story 4's §-refs as printed (fn cites, deduped). */
const STORY_4_GRAMMAR_REFS = ["920"];

/** Story 4's footnote-glossed headwords (no W-t-R block in this story). */
const STORY_4_VOCAB_LEMMAS = [
  "Servius Galba",
  "duodecimus",
  "Nantuātēs",
  "Veragrī",
  "Sedūnī",
  "lacus Lemannus",
  "castellum",
  "vīcus",
  "Octodūrus",
  "perficiō",
  "prope",
  "dēspērō",
  "ēruptiō",
  "subitō",
  "posterus",
  "aedificium",
];

// ── Story 4 — 4. DANGER IN THE ALPS (f.68–72) ────────────────────────────

const STORY_4: Latin2Story = {
  sectionId: "part2-story-4-alps",
  title: "4. DANGER IN THE ALPS",
  folioRange: [68, 72],
  pages: [
    {
      folio: 68,
      image: "IMG_1205",
      heads: [
        "4. DANGER IN THE ALPS",
        "CAESAR LEAVES GALBA IN WINTER QUARTERS",
        "PROTECTION OF THE TRADE ROUTE",
        "SUCCESS OF GALBA'S CAMPAIGN",
      ],
      latin: [
        {
          text:
            "Cum in Italiam proficīscerētur Caesar,¹ Servium Galbam² cum legiōne duodecimā³ et parte equitātūs in Nantuātēs,⁴ Veragrōs⁵ Sedūnōsque⁶ mīsit, quī ā fīnibus Allobrogum et lacū Lemannō⁷ et flūmine Rhodanō ad summās Alpēs pertinent. Nam propter hās gentēs mercātōrēs magnō cum perīculō per Alpēs hōc itinere⁸ ībant.",
          marginalLines: [5],
          footnoteNos: [1, 2, 3, 4, 5, 6, 7, 8],
        },
        {
          text:
            "Galba—secundīs proeliīs factīs castellīsque⁹ eōrum expugnātīs, missīs ad eum undique lēgātīs obsidibusque datīs et pāce factā—cōnstituit cohortēs duās in Nantuātibus⁴ collocāre, et ipse cum re-",
          footnoteNos: [9],
          runsOnto: "f.69 (\"liquīs ejus legiōnis…\")",
        },
      ],
      footnotes: [
        { no: 1, text: "In the autumn of 57 B.C." },
        {
          no: 2,
          text:
            "Servius (ī) Galba (ae), Servius Galba, one of those who later assassinated Caesar in the senate house at Rome.",
        },
        {
          no: 3,
          text:
            "duodecimus, a, um, twelfth. This legion had suffered heavy losses in the battle with the Nervii.",
        },
        { no: 4, text: "Nantuātēs, Nantuātum, the Nantuates (nān tū ā'tēz)." },
        { no: 5, text: "Veragrī, Veragrōrum, the Veragri (vêr'á grī)." },
        { no: 6, text: "Sedūnī, Sedūnōrum, the Seduni (sē dū'nī)." },
        { no: 7, text: "lacus (ūs) Lemannus (ī), Lake Geneva." },
        {
          no: 8,
          text: "hōc itinere; the road here led from Valais over the Great Saint Bernard Pass into Italy.",
        },
        { no: 9, text: "castellum, ī, fort." },
      ],
      notes: [
        "English under PROTECTION OF THE TRADE ROUTE (tribes levying tribute on merchants; Caesar determined to open the route; instructed Galba to set up winter quarters if necessary).",
      ],
    },
    {
      folio: 69,
      image: "IMG_1206",
      heads: ["THE ROMANS FORTIFY OCTODURUS", "SUDDEN DANGER"],
      latin: [
        {
          text:
            "liquīs ejus legiōnis cohortibus in vīcō¹⁰ Veragrōrum¹¹ quī appellātur Octodūrus¹² hiemāre. Hīc vīcus¹⁰ altissimīs montibus undique continētur et in duās partēs flūmine dīviditur. Itaque alteram ejus vīcī¹⁰ partem Gallīs concessit; alteram, ab eīs relictam, cohortibus dedit. Eum locum vallō fossāque mūnīvit.",
          marginalLines: [10],
          footnoteNos: [10, 11, 12],
          runsOnto: "carry-over from f.68 — sentence join \"cum re-|liquīs\"",
        },
        {
          text:
            "Post multōs diēs Galba per explōrātōrēs certior factus est omnēs ex eā parte vīcī¹⁰ quam Gallīs concesserat fūgisse, montēsque quibus vīcus¹⁰ continēbātur ā maximō Gallōrum numerō tenērī.",
          marginalLines: [15],
          footnoteNos: [10],
        },
      ],
      footnotes: [
        { no: 10, text: "vīcus, ī, village." },
        { no: 11, text: "Veragrī, Veragrōrum, the Veragri." },
        { no: 12, text: "Octodūrus, ī, Octodūrus, a village. See map on page 34." },
      ],
      notes: [
        "English (many causes had induced the mountaineers to resume the struggle … hostages in Roman hands) runs onto f.70.",
      ],
    },
    {
      folio: 70,
      image: "IMG_1207",
      heads: ["A COUNCIL OF WAR", "THE DECISION", "THE ATTACK"],
      latin: [
        {
          text:
            "Hīs rēbus nūntiātīs, Galba intellexit perīculum suīs esse maximum. Nam mūnītiōnēs nōndum perfectae¹³ sunt neque cōpia frūmentī in castrīs erat. Dēditiōne enim factā atque obsidibus datīs, Galba dē novō bellō nōn timuerat. Itaque centuriōnēs tribūnīsque mīlitum in concilium celeriter convēnērunt.",
          marginalLines: [20],
          footnoteNos: [13],
        },
        {
          text:
            "In eō conciliō omnēs intellexērunt sē in maximō salūtis perīculō esse. Vidēbant enim jam omnia ferē superiōra loca ā magnō hostium numerō complēta esse. Intellexērunt sē neque auxilia exspectāre posse neque frūmentī cōpiam habēre.",
          marginalLines: [25],
        },
        {
          text:
            "Itaque prope¹⁴ jam dēspērātā¹⁵ salūte, nōnnūllī arbitrābantur oportēre sē, impedimentīs relictīs, ēruptiōne¹⁶ factā, statim ad salūtem contendere. Tandem in conciliō cōnstituērunt castra dēfendere.",
          marginalLines: [30],
          footnoteNos: [14, 15, 16],
        },
      ],
      footnotes: [
        { no: 13, text: "perficiō, perficere, perfēcī, perfectus, 3, tr., complete, finish." },
        { no: 14, text: "prope, adv., almost." },
        { no: 15, text: "dēspērō, 1, tr., despair of." },
        { no: 16, text: "ēruptiō, ēruptiōnis, sortie, sally." },
      ],
      notes: [
        "OCR: the very first line runs into the gutter (\"…suīs esse maxi-\"), word clipped at the photo's right edge — reads as \"maximum\" by sense but END IS NOT VISIBLE; flag for re-verification (photo angle). Printed above per the photo-read's merged reading; not silently corrected beyond it.",
        'Boxed feature VERBATIM: "[NOTE TO THE STUDENT. Galba\'s situation is now clear to you: Caesar is far away in Italy; the rest of the Roman army is distantly scattered in garrisons throughout Gaul; no help can be expected; provisions are low and cannot be replenished. What would you do, were you Galba, surrounded and outnumbered, bearing the responsibility for a Roman legion and the honor of the Roman name?]" — the book\'s own decision-point pedagogy; reading-path lane, not an exercise.',
        'English carry-over ("and they feared that the troops were there not merely to protect the trade route but to take permanent possession of their lands").',
        'English under THE ATTACK runs onto f.71 ("The Romans had but a brief time to prepare, and then the enemy were attacking, hurling down stones and javelins from").',
      ],
    },
    {
      folio: 71,
      image: "IMG_1208",
      heads: ["A LAST HOPE", "THE SORTIE", "GALBA WITHDRAWS"],
      latin: [
        {
          text:
            "Mīlitēs quod jussī sunt faciēbant, et, cum subitō¹⁷ ex omnibus portīs¹⁸ impetum in Gallōs fēcissent, hostēs, perterritī, sustinēre nōn potuērunt. Ita commūtātā fortūnā, nostrī magnum hostium numerum interfēcērunt; reliquōs territōs in fugam dedērunt. Omnibus hostium cōpiīs pulsīs, nostrī sē in castra recēpērunt.",
          marginalLines: [35],
          footnoteNos: [17, 18],
        },
        {
          text:
            "Itaque hōc perīculō atque inopiā frūmentī permōtus, posterō diē,¹⁹ omnibus ejus vīcī²⁰ aedificiīs²¹ incēnsīs, in prōvinciam revertī contendit, ac, nūllō hoste prohibente, legiōnem in Nan-",
          footnoteNos: [19, 20, 21],
          runsOnto: "f.72 (\"tuātēs…\")",
        },
      ],
      footnotes: [
        { no: 17, text: "subitō, adv., suddenly." },
        { no: 18, text: "The camp had four gates." },
        {
          no: 19,
          text: "posterus, a, um, following, next; posterō diē; ablative of time when, Gr. 920.",
          grammarRefs: ["920"],
        },
        { no: 20, text: "vīcus, ī, village." },
        { no: 21, text: "aedificium, ī, building." },
      ],
      notes: [
        'English carry-over ("the heights upon the open camp. At first the Romans, true to their traditions, resisted vigorously … Even the wounded fought on till their strength was gone.").',
        "A LAST HOPE (English: six hours of fighting; senior centurion persuaded Galba; men stand quietly on the defensive, prepare a last desperate stroke).",
        'English lead under GALBA WITHDRAWS: "But the danger to his small garrison still remained and Galba had no mind to tempt fortune again."',
      ],
    },
    {
      folio: 72,
      image: "IMG_1209",
      latin: [
        {
          text:
            "tuātēs,²² inde in Allobrogēs, quī in prōvinciā incolunt, perdūxit ibique in hībernīs collocāvit.",
          marginalLines: [40],
          footnoteNos: [22],
          runsOnto: "carry-over from f.71 — sentence join \"in Nan-|tuātēs\"",
        },
      ],
      footnotes: [{ no: 22, text: "Nantuātēs, Nantuātum, the Nantuates." }],
      notes: [
        'English close: "Thus, for once, the Romans could not maintain their position. But they were to return." Rest of page blank. Story 4 END (68–72).',
      ],
    },
  ],
  grammarRefs: STORY_4_GRAMMAR_REFS,
  lineCensus: "running paragraphs with margin numbers 5–40 continuous (photo-read 2026-10-28).",
  specs: [
    {
      id: "sy-s4-vocab",
      kind: "vocab-recall",
      vocabScope: { sectionIds: ["part2-story-4-alps"], lemmas: STORY_4_VOCAB_LEMMAS },
      provenance: { book: "latin2", folio: 68 },
    },
    {
      id: "sy-s4-translate-l2e",
      kind: "translate-l2e",
      vocabScope: { sectionIds: ["part2-story-4-alps"] },
      params: { frameId: "sy-s4-blocks" },
      provenance: { book: "latin2", folio: 68 },
    },
    {
      id: "sy-s4-gr920",
      kind: "constructions-recall",
      grammarRef: "920",
      vocabScope: { sectionIds: ["part2-story-4-alps"] },
      provenance: { book: "latin2", folio: 71 },
    },
  ],
};

/** Story 5's §-refs as printed (fn cites + W-t-R cites, deduped, print order). */
const STORY_5_GRAMMAR_REFS = [
  "1024",
  "665",
  "675",
  "443",
  "870",
  "567",
  "729",
  "878",
  "741",
  "572",
  "695",
];

/** Story 5's W-t-R headwords (first form of each entry), in book order. */
const STORY_5_VOCAB_LEMMAS = [
  "expellō",
  "hiems",
  "nātiō",
  "regiō",
  "subitus",
  "Pūblius Crassus",
  "ōceanus",
  "praefectus",
  "complūrēs",
  "Veneti",
  "amplus",
  "ōra maritima",
  "nāvis",
  "Britannia",
  "nāvigō",
  "cōnsuēvī",
  "ūsus",
  "initium",
  "īdem",
  "permaneō",
  "sententia",
  "aedificō",
  "annus",
  "cōnfidō",
  "adjungō",
  "arcessō",
  "difficultās",
  "suprā",
  "licet",
  "rēs novae",
  "condiciō",
  "ōdī",
  "distribuō",
  "officium",
  "Quīntus Titūrius Sabinus",
  "manus",
  "Decimus Brūtus",
  "celeritās",
  "tempestās",
  "altitūdō",
  "adjiciō",
  "accēdō",
  "saeviō",
  "vadum",
  "cōnsistō",
  "frūstrā",
  "genus",
  "ōrnātus",
  "adversus",
  "vel",
  "singulī",
  "cōnstat",
  "pugna",
  "certāmen",
  "paulō",
  "lateō",
  "unde",
  "propinquus",
  "mare",
  "subitō",
  "opportūnus",
  "sōl",
  "occāsus",
  "aetās",
  "āmittō",
];

// ── Story 5 — 5. REVOLT ALONG THE SEACOAST (f.73–89) ─────────────────────

const STORY_5: Latin2Story = {
  sectionId: "part2-story-5-seacoast",
  title: "5. REVOLT ALONG THE SEACOAST",
  folioRange: [73, 89],
  pages: [
    {
      folio: 73,
      image: "IMG_1210",
      heads: ["5. REVOLT ALONG THE SEACOAST", "INTRODUCTION"],
      latin: [
        {
          text:
            "Multīs bellīs cōnfectīs, superātīs Belgīs, expulsīs Germānīs, victīs in Alpibus Sedūnīs,¹ Caesar pācātam esse Galliam existimābat. Itaque, initā hieme, in Illyricum² profectus est, nam eās quoque nātiōnēs adīre et regiōnēs cognōscere volēbat. Subitum autem bellum in Galliā ortum est. Ējus bellī haec fuit causa.",
          marginalLines: [5],
          footnoteNos: [1, 2],
        },
      ],
      wordsToRemember: [
        {
          latin: "expellō, expellere, expulī, expulsus",
          english: "drive out",
          type: "3, tr.",
        },
        { latin: "hiems, hiemis", english: "winter" },
        { latin: "nātiō, nātiōnis", english: "tribe, people" },
        { latin: "regiō, regiōnis", english: "quarter, region, territory" },
        { latin: "subitus, a, um", english: "sudden, unexpected" },
      ],
      footnotes: [
        { no: 1, text: "Sedūnī, Sedūnōrum, the Seduni (sé dū'nī), an Alpine tribe." },
        {
          no: 2,
          text:
            "Illyricum, ī, Illyricum (ĭ lĭr'ĭ kum), a region along the northeastern coast of the Adriatic Sea, also under Caesar's governorship.",
        },
      ],
      notes: [
        "English under INTRODUCTION (fire of patriotism; Veneti of Brittany; no turning back; every opponent speedily crushed).",
      ],
    },
    {
      folio: 74,
      image: "IMG_1211",
      notes: [
        "Map: Gallia — seacoast tribes (Veneti/Andes/Pictones/Santoni/Lexovii/Venelli). Folio-map row only (not re-read this session). No Latin text.",
      ],
    },
    {
      folio: 75,
      image: "IMG_1212",
      latin: [
        {
          text:
            "Pūblius Crassus cum legiōne septimā³ proximūs Ōceanō in Andibus⁴ hiemābat, sed in hīs locīs erat inopia frūmentī. Itaque praefectōs tribūnōsque mīlitum complūrēs in fīnitimās cīvitātēs frūmentī causā dīmīsit; quō in numerō est Titus Terrasidius⁵ missus in Esuviōs,⁶ Mārcus Trebius Gallus⁷ in Curiosolitēs,⁸ Quīntus Velānius⁹ cum Titō Sīliō¹⁰ in Venetōs.¹¹",
          marginalLines: [10],
          footnoteNos: [3, 4, 5, 6, 7, 8, 9, 10, 11],
        },
        {
          text:
            "Hūjus est cīvitātis longē amplissima auctōritās omnis ōrae maritimae regiōnum eārum quod et nāvēs habent Venetī plūrimās,",
          runsOnto: "f.76 (\"quibus in Britanniam…\")",
        },
      ],
      wordsToRemember: [
        {
          latin: "Pūblius (ī) Crassus (ī)",
          english: "Publius Crassus, a lieutenant on the immediate staff of Caesar",
        },
        { latin: "ōceanus, ī", english: "the ocean" },
        { latin: "praefectus, ī", english: "commander, officer, captain" },
        { latin: "complūrēs, complūra", english: "several, many" },
        {
          latin: "Veneti, Venetōrum",
          english:
            "the Veneti (vēn'ē tī), the most important tribe of the seacoast, instigators and leaders of the revolt",
        },
        { latin: "amplus, a, um", english: "large, splendid, magnificent" },
        { latin: "ōra (ae) maritima (ae)", english: "seacoast" },
        { latin: "nāvis, nāvis", english: "ship" },
      ],
      footnotes: [
        { no: 3, text: "septimus, a, um, seventh." },
        { no: 4, text: "Andēs, Andium, the Andes (ăn'dēz), a Gallic tribe north of the Loire." },
        {
          no: 5,
          text: "Titus (ī) Terrasidius (ī), Titus Terrasidius (tēr à sīd'ĭ ŭs), a Roman officer.",
        },
        { no: 6, text: "Esuviī, Esuviōrum, the Esuvii (é sú'vī ī), a tribe on the northern coast." },
        {
          no: 7,
          text: "Mārcus (ī) Trebius (ī) Gallus (ī), Marcus Trebius Gallus (găl'ŭs), a Roman officer.",
        },
        {
          no: 8,
          text: "Curiosolitēs, Curiosolitum, the Curiosolites (cū rī ó sōl'ĭ tēz), a tribe on the northern coast.",
        },
        {
          no: 9,
          text: "Quīntus (ī) Velānius (ī), Quintus Velanius (vé lá'nī ŭs), a Roman officer.",
        },
        { no: 10, text: "Titus (ī) Sīlius (ī), Titus Silius (sĭl'ĭ ŭs), a Roman officer." },
        {
          no: 11,
          text:
            "It was customary for the legions to live off the country in which they were quartered …",
          runsOnto: "f.76",
        },
      ],
    },
    {
      folio: 76,
      image: "IMG_1213",
      heads: ["THE VENETI SEIZE THE ROMAN ENVOYS"],
      latin: [
        {
          text:
            "quibus in Britanniam nāvigāre cōnsuērunt,¹² et scientiā¹³ atque ūsū nauticārum¹⁴ rērum reliquōs superant.",
          marginalLines: [15],
          footnoteNos: [12, 13, 14],
          runsOnto: "carry-over from f.75 — sentence join \"plūrimās,|quibus\"",
        },
        {
          text:
            "Ab hīs factum est initium bellī. Nam retinuērunt Sīlium¹⁵ et Velānium.¹⁶ Per eōs enim suōs sē obsidēs receptūrōs esse existimābant. Fīnitimī quoque, Venetōrum auctōritāte adductī, eādem dē causā Trebium¹⁷ Terrasidiumque¹⁸ retinuērunt et, celeriter missīs lēgātīs, per suōs princīpēs inter sē conjūrāvērunt.",
          marginalLines: [20],
          footnoteNos: [15, 16, 17, 18],
        },
      ],
      wordsToRemember: [
        { latin: "Britannia, ae", english: "Britain, England" },
        { latin: "nāvigō", english: "sail, navigate", type: "1, intr." },
        {
          latin: "cōnsuēvī, cōnsuētus",
          english:
            "have accustomed, have become accustomed, am accustomed. (Present tenses of cōnsuēvī are not common, but note that the perfect can have a PRESENT MEANING and the pluperfect a perfect meaning.)",
          type: "3, tr. and intr.; w. infin.",
        },
        { latin: "ūsus, ūs", english: "use, experience, skill" },
        { latin: "initium, ī", english: "beginning" },
        { latin: "īdem, eadem, idem", english: "same" },
      ],
      footnotes: [
        {
          no: 12,
          text: "cōnsuērunt; shortened form for cōnsuēvērunt, Gr. 1024.",
          grammarRefs: ["1024"],
        },
        { no: 13, text: "scientia, ae, knowledge." },
        { no: 14, text: "nauticus, a, um, nautical, naval." },
        { no: 15, text: "Sīlius, ī, Sīlius, a Roman officer." },
        { no: 16, text: "Velānius, ī, Velānius, a Roman officer." },
        { no: 17, text: "Trebius, ī, Trebius, a Roman officer." },
        { no: 18, text: "Terrasidius, ī, Terrasidius, a Roman officer." },
        {
          no: 11,
          text:
            "…ports, did not exist. Naturally, the requisitions of grain were resented by the local tribes. Besides, the Veneti, as the leading maritime tribe, had a monopoly of the commerce with Britain. They had heard that Caesar intended to invade that island, and, consequently, they feared Roman trade would supersede their own.",
          runsOnto: "continuation from f.75",
        },
      ],
    },
    {
      folio: 77,
      image: "IMG_1214",
      heads: ["CRASSUS REPORTS TO CAESAR"],
      latin: [
        {
          text:
            "Reliquās cīvitātēs sollicitāvērunt¹⁹ ut in eā lībertāte quam ā mājōribus accēpissent²⁰ permanērent. Omnī ōrā maritimā celeriter ad suam sententiam perductā, lēgātōs ad Pūblium Crassum mīsērunt. Lēgātī, \"Sī vīs tuōs recipere,\" inquiunt, \"obsidēs ad nōs remitte!\"",
          marginalLines: [25],
          footnoteNos: [19, 20],
        },
        {
          text:
            "Quibus dē rēbus Caesar ab Crassō certior factus est. Nāvēs longās²¹ aedificārī in flūmine Ligerī,²² quod in Ōceanum fluit, rēmigēs²³ ex prōvinciā comparārī, nautās cōgī jussit.",
          marginalLines: [30],
          footnoteNos: [21, 22, 23],
        },
      ],
      wordsToRemember: [
        {
          latin: "permaneō, permanēre, permānsī, permānsum",
          english: "remain, stay, persist (per + maneō)",
          type: "2, intr.",
        },
        { latin: "sententia, ae", english: "opinion, vote" },
        { latin: "aedificō", english: "build, construct (cf. edifice)", type: "1, tr." },
      ],
      footnotes: [
        { no: 19, text: "sollicitō, 1, tr., stir up." },
        {
          no: 20,
          text:
            "accēpissent; a subordinate clause in implied indirect discourse, Gr. 665, 675. Translate by the English indicative.",
          grammarRefs: ["665", "675"],
        },
        {
          no: 21,
          text:
            "A Roman warship was long and narrow, being built for speed; hence it was called nāvis longa. The transports (nāvēs onerāriae) were shorter and wider … metal beak (the rōstrum) … board them and carry on the fight as on land.",
        },
        { no: 22, text: "Liger, Ligeris (abl. -ī), the Loire (lwär), a river." },
        { no: 23, text: "rēmex, rēmigis, rower, oarsman." },
      ],
      notes: [
        'English para ("Throughout his proconsulate Caesar was in a position different from that of a modern viceroy …") runs onto f.78.',
      ],
    },
    {
      folio: 78,
      image: "IMG_1215",
      heads: ["THE VENETI PREPARE TO RESIST"],
      latin: [
        {
          text:
            "Hīs rēbus celeriter administrātīs, ipse, cum prīmum per annī tempus potuit, ad exercitum contendit.",
        },
        {
          text:
            "Venetī reliquaeque cīvitātēs, dē Caesaris adventū certiōrēs factī, bellum parāre et maximē ea quae ad ūsum nāvium pertinent parāre cōnstituērunt.",
          marginalLines: [35],
        },
        { text: "Multum autem nātūrā locī cōnfidēbant." },
      ],
      wordsToRemember: [
        { latin: "annus, ī", english: "year" },
        {
          latin: "cōnfidō, cōnfidere, cōnfīsus sum",
          english:
            "trust, hope, rely on. (Note that cōnfidō is deponent in the perfect tenses, e.g., cōnfīsus sum, I relied on.)",
          type: "3, intr.; w. abl.",
        },
      ],
      footnotes: [
        {
          no: 24,
          text: "T. Rice Holmes, Caesar's Conquest of Gaul. London, Oxford University Press, 1931. p. 88.",
        },
      ],
      notes: [
        "OCR: the perfect participle prints tight between \"cōnfīsus\"/\"cōfīsus\" (single/double f) in both spots on the page; verify at capture.",
        "English carry-over: Holmes block quote²⁴ on political supremacy, the Luca pact, five-year term.",
      ],
    },
    {
      folio: 79,
      image: "IMG_1216",
      latin: [
        {
          text:
            "Hīs initīs cōnsiliīs, oppida mūnīvērunt; frūmenta ex agrīs in oppida contulērunt; nāvēs in Venetiam,²⁶ ubi Caesarem prīmum",
          footnoteNos: [26],
          runsOnto: "f.80 (\"esse bellum gestūrum…\")",
        },
      ],
      footnotes: [
        { no: 25, text: "T. Rice Holmes, Caesar's Conquest of Gaul, pp. 89-90." },
        { no: 26, text: "Venetia, ae, Venetia (vê nē'shĭ ä), the country of the Veneti." },
      ],
      notes: [
        'Plate "A MEDITERRANEAN \'NAVIS LONGA\'" (—Courtesy of Metro-Goldwyn-Mayer) + caption (galley; trireme; turris in the prow; Caesar tells us, did little to reduce the overshadowing superiority in height of the ocean-going vessels of the Veneti).',
        'English block quote²⁵ (Holmes): "The coast of the Morbihan was pierced by long estuaries and broken by numerous inlets … founder in the tempestuous seas that buffeted the rock-bound shore."',
      ],
    },
    {
      folio: 80,
      image: "IMG_1217",
      heads: ["THE IMPORTANCE OF THE WAR"],
      latin: [
        {
          text: "esse bellum gestūrum existimābant, quam plūrimās potuērunt coēgērunt.",
          marginalLines: [40],
          runsOnto: "carry-over from f.79 — sentence join \"prīmum|esse\"",
        },
        {
          text:
            "Sociōs ad id bellum multōs fīnitimōs sibi adjūnxērunt. Auxilia ex Britannia, quae contrā eās regiōnēs posita est, arcessīvērunt.",
        },
        {
          text:
            "Erant hae difficultātēs bellī gerendī²⁷ quās suprā ostendimus; sed tamen multa Caesarem ad id bellum incitābant—injūriae retentōrum equitum Rōmānōrum, rebellīō²⁸ facta post dēditiōnem, dēfectiō²⁹ datīs obsidibus, tōt cīvitātum conjūrātiō—nē reliquae nātiōnēs sibi idem licēre arbitrārentur. Itaque, cum intellegeret omnēs ferē Gallōs novīs rēbus studēre et ad bellum celeriter incitārī, omnēs autem hominēs nātūrā lībertātī studēre et condiciōnem servitūtīs ōdisse, priusquam plūrēs cīvitātēs inter sē conjūrārent,³⁰ exercitum lātius distribuere cōnstituit.³¹",
          marginalLines: [45, 50],
          footnoteNos: [27, 28, 29, 30, 31],
        },
      ],
      wordsToRemember: [
        { latin: "adjungō, adjungere, adjūnxī, adjūnctus", english: "join to, add, unite", type: "3, tr." },
        { latin: "arcessō, arcessere, arcessīvī, arcessītus", english: "summon", type: "3, tr." },
        { latin: "difficultās, difficultātīs", english: "difficulty, trouble" },
        { latin: "suprā", english: "above", type: "adv." },
        {
          latin: "licet, licēre, licuit",
          english: "it is allowed, it is permitted",
          type: "2, intr.; w. dat. of person; acc. w. infin.",
        },
        { latin: "rēs (rērum) novae (ārum)", english: "revolution" },
        {
          latin: "condiciō, condiciōnis",
          english: "condition, state, agreement; (pl.) terms",
        },
        {
          latin: "ōdī, ōdīsse",
          english: "hate; perfect tense with present meaning",
          type: "tr.",
        },
        {
          latin: "distribuō, distribuere, distribuī, distribūtus",
          english: "distribute",
          type: "3, tr.",
        },
      ],
      footnotes: [
        {
          no: 27,
          text: "bellī gerendī: of waging war; gerundive construction, Gr. 870.",
          grammarRefs: ["870"],
        },
        { no: 28, text: "rebelliō, rebelliōnis, renewal of war, revolt." },
        { no: 29, text: "dēfectiō, dēfectiōnis, desertion, rebellion." },
        {
          no: 30,
          text: "priusquam . . . conjūrārent: before . . . (they) should conspire; Gr. 567.",
          grammarRefs: ["567"],
        },
        {
          no: 31,
          text:
            "The great danger was that the courageous action of the Veneti might throw all of Gaul into revolt. This would put Caesar's small forces in a critical position",
          runsOnto: "tail not re-seen — verify at capture",
        },
      ],
      notes: [
        'OCR: "condiciōnem servitūtīs ōdisse" — gen. printed looks like "servitūtīs" (expected classical gen. sg. "servitūtis"); print as seen, verify from photo.',
        "W-t-R line \"ōdī\" cites Gr. 443 (recorded in the story's grammarRefs).",
      ],
    },
    {
      folio: 81,
      image: "IMG_1218",
      heads: ["STRATEGIC DISTRIBUTION OF GARRISONS"],
      latin: [
        {
          text:
            "Itaque Titum Labiēnum, lēgātum, in Trēverōs,³² quī proximi flūminī Rhēnō sunt, cum equitātū mīsit. Huic mandāvit ut Rēmōs³³ reliquōsque Belgās adīret atque in officiō continēret, Germānōsque, quī auxiliō³⁴ ā Belgīs arcessitī dicēbantur, sī per vim nāvibus flūmen trānsīre cōnārentur,³⁵ prohibēret. Pūblium Crassum cum cohortibus duodecim³⁶ et magnō numerō equitātūs in Aquitāniam³⁷ proficīscī jussit, nē ex hīs nātiōnibus auxilia in Galliam mitterentur ac tantae nātiōnēs conjungerentur. Quīntum Titūrium Sabīnum, lēgātum, cum legiōnibus tribus in Venellōs,³⁸ Curiosolitēs,³⁹ Lexoviōsque⁴⁰ mīsit quī eam manum distineret.⁴¹",
          marginalLines: [55, 65],
          footnoteNos: [32, 33, 34, 35, 36, 37, 38, 39, 40, 41],
        },
      ],
      wordsToRemember: [
        { latin: "officium, ī", english: "service, allegiance, duty" },
        {
          latin: "Quīntus (ī) Titūrius (ī) Sabīnus (ī)",
          english: "Quintus Titurius Sabinus (sà bĭ'nŭs), a lieutenant on Caesar's staff",
        },
        { latin: "manus, ūs", english: "hand, troop, band", gender: "f." },
      ],
      footnotes: [
        { no: 32, text: "Trēverī, Trēverōrum, the Treveri (trêv'é rī)." },
        { no: 33, text: "Rēmī, Rēmōrum, the Remi (rē'mī)." },
        { no: 34, text: "auxiliō; dative of purpose, Gr. 729.", grammarRefs: ["729"] },
        { no: 35, text: "sī . . . cōnārentur: if . . . they should try." },
        { no: 36, text: "duodecim, twelve." },
        { no: 37, text: "Aquitānia, ae, Aquitania (ăk wī tā'nĭ ä)." },
        { no: 38, text: "Venellī, Venellōrum, the Venelli (vé nĕl'ī)." },
        { no: 39, text: "Curiosolitēs, Curiosolitum, the Curiosolites." },
        { no: 40, text: "Lexoviī, Lexoviōrum, the Lexovii (lĕks ó'vĭ ī)." },
        {
          no: 41,
          text: "distineō, distinēre, distinuī, distentus, 2, tr., keep apart, divide, isolate.",
        },
      ],
    },
    {
      folio: 82,
      image: "IMG_1219",
      heads: ["THE DIFFICULTIES OF THE CAMPAIGN"],
      latin: [
        {
          text:
            "Decimum Brūtum classī nāvibusque, quās ex Pictonibus⁴² et Santonīs⁴³ reliquisque pācātis regiōnibus convenīre jusserat, praefēcit, et, cum prīmum potuit, in Venetōs proficīscī jussit. Ipse eō cum reliquīs⁴⁴ cōpiīs contendit.",
          footnoteNos: [42, 43, 44],
        },
      ],
      wordsToRemember: [
        {
          latin: "Decimus (ī) Brūtus (ī)",
          english: "Decimus Brutus (brōō'tŭs), one of Caesar's trusted lieutenants",
        },
      ],
      footnotes: [
        { no: 42, text: "Pictōnēs, Pictōnum, the Pictones (pĭk tō'nēz)." },
        { no: 43, text: "Santonī, Santonōrum, the Santoni (săn tō'nī)." },
        {
          no: 44,
          text:
            "After the distribution of his forces Caesar had probably three legions and eight cohorts to carry on the sea and land campaign against the Veneti.",
        },
      ],
      notes: [
        "English block quote under THE DIFFICULTIES OF THE CAMPAIGN (strongholds at tongue-ends/promontories; tide in every 12 hours; ships damaged in shoal water when tide ebbed; siege-works mole built level to town-walls; natives ship off stuff and retire to nearest strongholds; pursued these tactics most of summer because our ships detained by foul weather; navigation difficulty on vast open sea, strong tides, few harbours). No footnote number printed on the block.",
        "No marg. line numbers on this page (short Latin block; census ran 5–65 through f.81).",
        "The W-t-R head on this page is printed singular: WORD TO REMEMBER.",
      ],
    },
    {
      folio: 83,
      image: "IMG_1220",
      notes: [
        'Full-page illus: "A ROMAN SIEGE TOWER" (Instituto Nazionale Luce); folio interp. between 82/84. No Latin text.',
      ],
    },
    {
      folio: 84,
      image: "IMG_1221",
      latin: [
        {
          text:
            "Nostra classis ūnā celeritāte et pulsū⁴⁶ rēmōrum⁴⁷ classem Venetōrum superābat; illīs reliqua, prō locī nātūrā, prō vī tempestātum, erant accommodātiōra.⁴⁸",
          marginalLines: [70],
          footnoteNos: [46, 47, 48],
        },
        {
          text:
            "Neque enim eis nostrae rōstrō⁴⁹ nocēre poterant (tanta in eīs erat firmitūdō⁵⁰), neque propter altitūdinem facile tēlum adjiciēbātur,",
          footnoteNos: [49, 50],
          runsOnto: "f.85 (\"et eādem dē causā…\")",
        },
      ],
      wordsToRemember: [
        { latin: "celeritās, celeritātis", english: "speed, swiftness (cf. celeriter)" },
        { latin: "tempestās, tempestātis", english: "storm, weather" },
        { latin: "altitūdō, altitūdinis", english: "height (cf. altus)" },
        {
          latin: "adjiciō, adjicere, adjēcī, adjectus",
          english: "throw to, throw up, hurl (ad + jiciō)",
          type: "3, tr.",
        },
      ],
      footnotes: [
        {
          no: 45,
          text:
            "Caesar, The Gallic War, translated by H. J. Edwards. Loeb Classical Library, Harvard University Press. pp. 153 and 155.",
        },
        { no: 46, text: "pulsus, ūs, stroke." },
        { no: 47, text: "rēmus, ī, oar." },
        { no: 48, text: "accommodātus, a, um, adapted." },
        { no: 49, text: "rōstrum, ī, beak, prow (armored)." },
        { no: 50, text: "firmitūdō, firmitūdinis, strength, solidity." },
      ],
      notes: [
        'English block quote⁴⁵ — the Veneti ships described (Caesar, The Gallic War, trans. H. J. Edwards, Loeb): "Not so the ships of the Gauls, for they were built and equipped in the following fashion. Their keels were considerably more flat than those of our ships, that they might more easily weather shoals and ebb-tide. Their prows were very lofty, and their sterns were similarly adapted to meet the force of waves and storms. The ships were made entirely of oak, to endure any violence and buffeting. The cross-pieces were beams a foot thick, fastened with iron nails as thick as a thumb. The anchors were attached by iron chains instead of cables. Skins and pieces of leather finely finished were used instead of sails, either because the natives had no supply of flax and no knowledge of its use, or, more probably, because they thought that the mighty ocean-storms and hurricanes could not be ridden out, nor the mighty burden of their ships conveniently controlled by means of sails."',
      ],
    },
    {
      folio: 85,
      image: "IMG_1222",
      heads: ["UNSUCCESSFUL SIEGE OPERATIONS", "THE FLEET ARRIVES"],
      latin: [
        {
          text: "et eādem dē causā minus commodē⁵¹ cōpulīs⁵² continēbantur.",
          footnoteNos: [51, 52],
          runsOnto: "carry-over from f.84 — sentence join \"adjiciēbātur,|et\"",
        },
        {
          text:
            "Accēdēbat ut, cum saevīre ventus coepisset et nāvēs sē ventō dēdissent, et tempestātem ferent facilius et in vadīs cōnsisterent tūtius et, ab aestū⁵³ relictae, nihil saxa⁵⁴ timērent. Quārum rērum omnium cāsus⁵⁵ nostrīs nāvibus erat vehementer timendus.⁵⁶",
          marginalLines: [75, 80],
          footnoteNos: [53, 54, 55, 56],
        },
        {
          text:
            "Complūrībus expugnātīs oppidīs, Caesar, ubi intellēxit frūstrā tantum labōrem sūmī neque hostium fugam, captīs oppidīs, reprimī posse neque eīs nocērī posse,⁵⁷ exspectāre classem cōnstituit.",
          footnoteNos: [57],
        },
        {
          text: "Quae ubi convēnit ac prīmum ab hostibus vīsa est, circiter du-",
          marginalLines: [85],
          runsOnto: "f.86 (\"centae vigintī…\")",
        },
      ],
      wordsToRemember: [
        {
          latin: "accēdō, accēdere, accessī, accessum",
          english: "come to, approach, is added (cf. accession)",
          type: "3, intr.",
        },
        { latin: "saeviō", english: "rage, am fierce", type: "4, intr." },
        { latin: "vadum, ī", english: "ford (of a river), shallow (of the sea)" },
        {
          latin: "cōnsistō, cōnsistere, cōnstitī",
          english:
            "take a position, halt, remain, form (of soldiers), ride at anchor (of ships)",
          type: "3, intr.",
        },
        { latin: "frūstrā", english: "in vain, to no purpose", type: "adv." },
      ],
      footnotes: [
        { no: 51, text: "commodē, adv., readily, easily." },
        { no: 52, text: "cōpula, ae, grappling-hook." },
        { no: 53, text: "aestus, ūs, swelling, tide." },
        { no: 54, text: "saxum, ī, rock." },
        { no: 55, text: "cāsus, ūs, chance, misfortune, happening." },
        {
          no: 56,
          text: "timendus, a, um; gerundive of timeō: to be feared; Gr. 878.",
          grammarRefs: ["878"],
        },
        {
          no: 57,
          text:
            "Verbs that take a dative object must be used impersonally in the passive, retaining the dative object, Gr. 741. eīs nocērī posse: that it was not possible to injure them (lit., that it was not possible to be injured to them).",
          grammarRefs: ["741"],
        },
      ],
    },
    {
      folio: 86,
      image: "IMG_1223",
      heads: ["A ROMAN TRICK"],
      latin: [
        {
          text:
            "centae vigintī⁵⁸ nāvēs eōrum, parātissimae atque omnī genere armōrum ōrnātissimae, profectae ex portū, nostrīs adversae cōnstitērunt.",
          footnoteNos: [58],
          runsOnto: "carry-over from f.85 — sentence join \"circiter du-|centae\"",
        },
        {
          text:
            "Neque satis Brūtō, quī classī praerat, vel tribūnīs militum centuriōnībusque quibus singulae nāvēs erant attribūtae,⁵⁹ cōnstābat quid agerent aut quam ratiōnem pugnae inīrent.",
          marginalLines: [90],
          footnoteNos: [59],
        },
        { text: "Rōstrō⁶⁰ enim nocērī nōn posse cognōverant.", footnoteNos: [60] },
      ],
      wordsToRemember: [
        { latin: "genus, generis", english: "race, tribe, kind", gender: "n." },
        { latin: "ōrnātus, a, um", english: "equipped, fitted out" },
        {
          latin: "adversus, a, um",
          english: "w. dat., opposite, unfavorable, unsuccessful",
        },
        { latin: "vel", english: "or", type: "conj." },
        { latin: "singulī, ae, a", english: "one each" },
        {
          latin: "cōnstat, cōnstāre, cōnstitit",
          english: "it is agreed, it is certain, it is evident, it is known",
          type: "1, intr.",
        },
        { latin: "pugna, ae", english: "fight, battle" },
      ],
      footnotes: [
        { no: 58, text: "ducentī (ae, a) vīgintī, two hundred and twenty." },
        { no: 59, text: "attribuō, attribuere, attribuī, attribūtus, 3, tr., assign." },
        { no: 60, text: "rōstrum, ī, beak, prow (armored)." },
        { no: 61, text: "T. Rice Holmes, Caesar's Conquest of Gaul, p. 66." },
      ],
      notes: [
        "English block quote⁶¹ (A ROMAN TRICK: deck-turrets run up but overtopped by lofty poops; Roman engineers' contrivance — two or more galleys row up close to one enemy ship, sharp hooks on long poles catch the halyards, pulled taut, rowers ply oars, sudden strain snaps the ropes, down fall the yards, troops clamber onto the helpless hulk).",
      ],
    },
    {
      folio: 87,
      image: "IMG_1224",
      latin: [
        {
          text:
            "Reliquum erat certāmen positum in virtūte, quā nostrī mīlitēs facile superābant, atque eō magis quod⁶² in cōnspectū Caesaris atque omnis exercitūs rēs gerēbātur ut nūllum paulō fortius factum latēre posset.",
          footnoteNos: [62],
        },
        {
          text:
            "Omnēs enim collēs ac loca superiōra, unde erat propinquus dēspectus⁶³ in mare, ab exercitū tenēbantur.",
          footnoteNos: [63],
        },
      ],
      wordsToRemember: [
        { latin: "certāmen, certāminis", english: "struggle, contest" },
        { latin: "paulō", english: "abl. of degree of difference, by a little, a little" },
        {
          latin: "lateō, latēre, latuī",
          english: "escape notice, lurk, am hidden",
          type: "2, intr.",
        },
        { latin: "unde", english: "whence, from where", type: "adv." },
        { latin: "propinquus, a, um", english: "near, neighboring" },
        { latin: "mare, maris", english: "sea; declined like neuter of gravis, grave" },
      ],
      footnotes: [
        { no: 62, text: "quod, because; Gr. 572.", grammarRefs: ["572"] },
        { no: 63, text: "dēspectus, ūs, a looking down, view." },
      ],
      notes: [
        'Illus (top): "AN ANCIENT SEA FIGHT" (drawing, rammed oared warship). Folio interp. between 86/88 (folio corner not in frame).',
        '⚠ f.87\'s marginal number at the right edge is cropped in frame — reads "9…", expected ≈95; verify at capture (photo-read flag; mirrored in the story\'s lineCensus).',
      ],
    },
    {
      folio: 88,
      image: "IMG_1225",
      heads: ["A COMPLETE VICTORY", "UNCONDITIONAL SURRENDER"],
      latin: [
        {
          text:
            "Itaque, dējectīs antemnīs,⁶⁴ mīlitēs summā vī trānscendere⁶⁵ in hostium nāvēs contendēbant.",
          marginalLines: [100],
          footnoteNos: [64, 65],
        },
        {
          text:
            "Quod postquam barbarī fierī animadvertērunt, expugnātīs complūrībus nāvibus, fugā salūtem petere contendērunt. Ac jam conversīs nāvibus in eam partem quō ventus ferēbat, tanta subitō tranquillitās⁶⁶ facta est ut sē ex locō movēre nōn possent.⁶⁷ Quae rēs maximē fuit opportūna. Nam singulās nāvēs nostrī expugnāvērunt ut paucae ex omnī numerō noctis interventū⁶⁸ ad terram pervenīrent. Ab hōrā ferē quārtā usque ad sōlis occāsum pugnābātur.",
          marginalLines: [105],
          footnoteNos: [66, 67, 68],
        },
        {
          text: "Quō proeliō bellum Venetōrum tōtīusque ōrae maritimae cōnfectum est.",
          marginalLines: [110],
        },
      ],
      wordsToRemember: [
        { latin: "subitō", english: "suddenly", type: "adv." },
        {
          latin: "opportūnus, a, um",
          english: "fit, opportune, favorable, advantageous",
        },
        { latin: "sōl, sōlis", english: "the sun", gender: "m." },
        {
          latin: "occāsus, ūs",
          english: "falling down, setting; sōlis occāsus: sunset",
        },
      ],
      footnotes: [
        { no: 64, text: "antemna, ae, sail yard." },
        {
          no: 65,
          text: "trānscendō, trānscendere, trānscendī, trānscēnsus, 3, tr., board, climb over.",
        },
        { no: 66, text: "tranquillitās, tranquillitātis, calm." },
        { no: 67, text: "The Veneti depended entirely on sails; they had no rowers." },
        { no: 68, text: "interventus, ūs, coming on, aid." },
      ],
    },
    {
      folio: 89,
      image: "IMG_1226",
      heads: ["CAESAR'S RETALIATION"],
      latin: [
        {
          text:
            "Omnis enim juventūs,⁶⁹ omnēs etiam graviōris aetātis,⁷⁰ eō convēnerant, et omnēs nāvēs in ūnum locum coēgerant.",
          footnoteNos: [69, 70],
        },
        {
          text:
            "Quibus āmissīs, reliquī neque in alium locum sē recipere neque oppida dēfendere poterant.",
          marginalLines: [115],
        },
        { text: "Itaque sē suāque omnia Caesarī dēdidērunt." },
      ],
      wordsToRemember: [
        {
          latin: "aetās, aetātis",
          english: "age",
        },
        { latin: "āmittō, āmittere, āmīsī, āmissus", english: "lose", type: "3, tr." },
      ],
      footnotes: [
        {
          no: 69,
          text:
            "juventūs, juventūtis, f., the youth (within the age group 17 to 45 years), a collective noun.",
        },
        { no: 70, text: "graviōris aetātis; descriptive genitive, Gr. 695.", grammarRefs: ["695"] },
        { no: 71, text: "T. Rice Holmes, Caesar's Conquest of Gaul, p. 91." },
      ],
      notes: [
        'English block quote⁷¹ (CAESAR\'S RETALIATION): "They had made a very gallant fight for freedom; and Caesar respected a brave enemy: but he always took the straightest path to gain his end. He determined to teach the whole Gallic people, by a terrible lesson, that it was dangerous to rebel. As the Venetian senate were responsible for the act of violence which had led to the war, every man of them was put to death; and all the rest of the tribe, or all that could be caught, were sold into slavery." Rest of page blank — Story 5 END (73–89).',
      ],
    },
  ],
  grammarRefs: STORY_5_GRAMMAR_REFS,
  lineCensus:
    "Marg. line census 5–115 continuous (f.87's marg. number cropped in frame, flagged). Ftn numbering 1–71 continuous (photo-read 2026-10-28).",
  specs: [
    {
      id: "sy-s5-vocab",
      kind: "vocab-recall",
      vocabScope: { sectionIds: ["part2-story-5-seacoast"], lemmas: STORY_5_VOCAB_LEMMAS },
      provenance: { book: "latin2", folio: 73 },
    },
    {
      id: "sy-s5-translate-l2e",
      kind: "translate-l2e",
      vocabScope: { sectionIds: ["part2-story-5-seacoast"] },
      params: { frameId: "sy-s5-blocks" },
      provenance: { book: "latin2", folio: 73 },
    },
    {
      id: "sy-s5-parse",
      kind: "parse",
      vocabScope: { sectionIds: ["part2-story-5-seacoast"] },
      provenance: { book: "latin2", folio: 73 },
    },
    {
      id: "sy-s5-gr1024",
      kind: "constructions-recall",
      grammarRef: "1024",
      vocabScope: { sectionIds: ["part2-story-5-seacoast"] },
      provenance: { book: "latin2", folio: 76 },
    },
    {
      id: "sy-s5-gr665",
      kind: "constructions-recall",
      grammarRef: "665",
      vocabScope: { sectionIds: ["part2-story-5-seacoast"] },
      provenance: { book: "latin2", folio: 77 },
    },
    {
      id: "sy-s5-gr675",
      kind: "constructions-recall",
      grammarRef: "675",
      vocabScope: { sectionIds: ["part2-story-5-seacoast"] },
      provenance: { book: "latin2", folio: 77 },
    },
    {
      id: "sy-s5-gr443",
      kind: "constructions-recall",
      grammarRef: "443",
      vocabScope: { sectionIds: ["part2-story-5-seacoast"] },
      provenance: { book: "latin2", folio: 80 },
    },
    {
      id: "sy-s5-gr870",
      kind: "constructions-recall",
      grammarRef: "870",
      vocabScope: { sectionIds: ["part2-story-5-seacoast"] },
      provenance: { book: "latin2", folio: 80 },
    },
    {
      id: "sy-s5-gr567",
      kind: "constructions-recall",
      grammarRef: "567",
      vocabScope: { sectionIds: ["part2-story-5-seacoast"] },
      provenance: { book: "latin2", folio: 80 },
    },
    {
      id: "sy-s5-gr729",
      kind: "constructions-recall",
      grammarRef: "729",
      vocabScope: { sectionIds: ["part2-story-5-seacoast"] },
      provenance: { book: "latin2", folio: 81 },
    },
    {
      id: "sy-s5-gr878",
      kind: "constructions-recall",
      grammarRef: "878",
      vocabScope: { sectionIds: ["part2-story-5-seacoast"] },
      provenance: { book: "latin2", folio: 85 },
    },
    {
      id: "sy-s5-gr741",
      kind: "constructions-recall",
      grammarRef: "741",
      vocabScope: { sectionIds: ["part2-story-5-seacoast"] },
      provenance: { book: "latin2", folio: 85 },
    },
    {
      id: "sy-s5-gr572",
      kind: "constructions-recall",
      grammarRef: "572",
      vocabScope: { sectionIds: ["part2-story-5-seacoast"] },
      provenance: { book: "latin2", folio: 87 },
    },
    {
      id: "sy-s5-gr695",
      kind: "constructions-recall",
      grammarRef: "695",
      vocabScope: { sectionIds: ["part2-story-5-seacoast"] },
      provenance: { book: "latin2", folio: 89 },
    },
  ],
};


/** Story 6's §-refs as printed (fn cites, deduped). */
const STORY_6_GRAMMAR_REFS = ["922"];

/** Story 6's footnote-glossed headwords (no W-t-R block in this story). */
const STORY_6_VOCAB_LEMMAS = [
  "Suēbī",
  "Usipetēs",
  "Tēncterī",
  "īnfluō",
  "Menapiī",
  "ad",
  "aedificium",
  "clam",
  "simulō",
  "trīduī viam",
  "rūrsus",
  "inopīnāns",
  "opprimō",
  "cōpiīs",
  "alō",
  "animus",
  "rēs frūmentāria",
  "dēligō",
  "discussus",
  "perfidia",
  "inrumpō",
  "paulisper",
  "carrus",
  "multitūdō",
  "mulier",
  "abjiciō",
  "ējiciō",
  "cōnfluēns",
  "Mosa",
  "pereō",
  "incolumis",
];

// ── Story 6 — 6. THE MASSACRE OF THE USIPETES (f.90–98) ──────────────────

const STORY_6: Latin2Story = {
  sectionId: "part2-story-6-usipetes",
  title: "6. THE MASSACRE OF THE USIPETES",
  folioRange: [90, 98],
  pages: [
    {
      folio: 90,
      image: "IMG_1227",
      heads: ["6. THE MASSACRE OF THE USIPETES", "INTRODUCTION", "THE ARRIVAL OF THE GERMANS"],
      latin: [
        {
          text:
            "Suēbōrum² gēns est longē maxima et fortissima Germānōrum omnium. Cum fīnitimīs gentibus bellum saepe gerēbant. Suēbōrum² impetūs Usipetēs³ et Tēncterī⁴ diūtius sustinēre nōn po-",
          footnoteNos: [2, 3, 4],
          runsOnto: "f.91 (\"terant. Itaque hī ex fīnibus…\")",
        },
      ],
      footnotes: [
        { no: 1, text: "See \"The German Peril,\" pages 51-53." },
        {
          no: 2,
          text: "Suēbī, Suēbōrum, the Suebi, a powerful nation of central Germany including several tribes.",
        },
        { no: 3, text: "Usipetēs, Usipetum, the Usipetes (ū sĭp ē tēz)." },
        { no: 4, text: "Tēncterī, Tēncterōrum, the Tencteri (tĕngk tē rī)." },
      ],
      notes: [
        "English intro paras (Caesar's defeat of Ariovistus gained two advantages — posed as defender of the Gauls against German invasion, of immense value in reconciling the Gallic tribes to his control; drove from Gaul the one power strong enough to challenge Roman influence; campaign committed him to continued vigilance along the eastern frontier—the Rhine. // 55 B.C.: a German horde of some 400,000 persons appeared on the eastern bank of the Rhine — the Usipetes and the Tencteri, driven from central Germany by the warlike Suebi, seeking land and food in Gaul; if allowed in, a new powerful rival; disaffected Gauls might welcome them as allies; only vigorous and rapid action could protect Roman—and his own—interests).",
        "fn¹ rides the English intro para. No W-t-R block on this page; no marg. line numbers (short block).",
      ],
    },
    {
      folio: 91,
      image: "IMG_1228",
      heads: ["THE MENAPII PREVENT A CROSSING", "THE GERMAN STRATAGEM"],
      latin: [
        {
          text:
            "terant. Itaque hī ex fīnibus suīs exiērunt et tandem ad Rhēnum pervēnērunt et id flūmen, nōn longē ā marī⁵ quō Rhēnus īnfluit,⁶ trānsīre cōnstituērunt. Menapiī⁷ hās regiōnēs incolēbant.",
          lineNo: 5,
          footnoteNos: [5, 6, 7],
          runsOnto: "carry-over from f.90 — sentence join \"po-|terant\"",
        },
        {
          text:
            "Hī ad⁸ utramque rīpam flūminis agrōs et aedificia⁹ habēbant sed, Germānōrum¹⁰ adventū perterritī, ex eīs agrīs quōs trāns flūmen habuerant in Galliam fūgērunt et, collocaātīs in rīpā praesidiīs, Germānōs trānsīre prohibēbant.",
          lineNo: 10,
          footnoteNos: [8, 9, 10],
        },
        {
          text:
            "Illī, cum neque vī contendere propter inopiam nāvium¹¹ neque clam¹² trānsīre propter praesidia Menapiōrum⁷ possent, revertī sē in suās regiōnēs simulāvērunt¹³ et trīduī viam¹⁴ prōgressī rūrsus¹⁵ revertērunt.¹⁶",
          lineNo: 15,
          footnoteNos: [11, 12, 13, 14, 15, 16],
        },
        {
          text:
            "Eōrum equitātus, hōc itinere ūnā nocte¹⁷ cōnfectō, inopīnantēs¹⁸ Menapiōs⁷ subitō oppressit¹⁹ quī, dē Germānōrum profectiōne per explōrātōrēs certiōrēs factī, sine metū trāns Rhēnum in suōs agrōs reverterant. Hīs interfectīs nāvibusque eōrum captīs, Germānī flūmen celeriter trānsiērunt atque reliquam partem Menapiōrum¹³ subitō oppressērunt.¹⁹",
          footnoteNos: [17, 18, 19, 13, 19],
        },
      ],
      footnotes: [
        { no: 5, text: "See map, page 100." },
        { no: 6, text: "īnfluō, īnfluere, īnflūxī, 3, intr., flow into, empty into." },
        { no: 7, text: "Menapiī, Menapiōrum, the Menapiī (mē nā'pī ī), a Gallic tribe." },
        { no: 8, text: "ad; we would say on." },
        { no: 9, text: "aedificium, ī, building." },
        { no: 10, text: "The Usipetes and the Tencteri numbered about 430,000 persons." },
        { no: 11, text: "The Menapii had, of course, taken all the boats to the western bank." },
        { no: 12, text: "clam, adv., secretly." },
        { no: 13, text: "simulō, 1, tr.; acc. w. infin., pretend." },
        { no: 14, text: "trīduī viam: a three days' journey." },
        { no: 15, text: "rūrsus, adv., again." },
        { no: 16, text: "Revertor in the perfect has two forms, reversus sum or revertī." },
        {
          no: 17,
          text: "ūnā nocte; time within which, Gr. 922.",
          grammarRefs: ["922"],
        },
        { no: 18, text: "inopīnāns (gen. inopīnantis), unawares, not expecting, off-guard." },
        { no: 19, text: "opprimō, opprimere, oppressī, oppressus, 3, tr., overwhelm, surprise." },
      ],
      notes: [
        "OCR: \"collocaātīs\" prints with doubled a (expected \"collocātīs\"); print as seen, verify from photo.",
        "OCR: final \"Menapiōrum¹³\" — superscript prints as ¹³ but fn13 = simulō; likely intended ⁷ (Menapii) as earlier in the page; verify at capture.",
        "No W-t-R block on this page.",
      ],
    },
    {
      folio: 92,
      image: "IMG_1229",
      heads: ["CAESAR RETURNS TO GAUL", "THE PLEA OF THE ENVOYS—CAESAR'S ANSWER"],
      latin: [
        {
          text:
            "²⁰ Omnibus eōrum aedificiīs²⁰ occupātīs, reliquam partem hiemis sē eōrum cōpiīs²¹ aluērunt.²²",
          lineNo: 20,
          footnoteNos: [20, 21, 22],
          runsOnto: "carry-over from f.91",
        },
        {
          text:
            "Hīs dē rēbus Caesar, quī in Galliā Citeriōre erat, certior factus est.",
        },
        {
          text:
            "Principibus Galliae undique ad sē vocātīs, Caesar, animīs²³ eōrum cōnfīrmātīs equitātūque imperātō, bellum cum Germānīs gerere cōnstituit. Rē frūmentāriā²⁴ comparātā equitibusque dēlēctīs,²⁵ iter in ea loca facere coepit quibus in locīs esse Germānōs audiēbat.",
          lineNo: 25,
          footnoteNos: [23, 24, 25],
        },
        {
          text:
            "Ā quibus cum nōn longē abesset, lēgātī ab eīs vēnērunt quōrum haec fuit ōrātiō:",
          lineNo: 30,
        },
      ],
      footnotes: [
        { no: 20, text: "aedificium, ī, building." },
        { no: 21, text: "cōpiīs; i.e., on the supplies stored up by the Menapii." },
        { no: 22, text: "alō, alere, aluī, 3, tr., feed, support." },
        { no: 23, text: "animus, ī, mind, spirit." },
        { no: 24, text: "rēs (rei) frūmentāria (ae), grain supply." },
        {
          no: 25,
          text: "dēligō, dēligere, dēlēgī, dēlēctus, 3, tr., select. Caesar picked out the most trustworthy contingents from the cavalry he had levied on the Gauls.",
        },
      ],
      notes: [
        "English para (danger of a serious general revolt; set out earlier than usual; some tribes already secretly negotiating with the Germans; Germans moving deeper; Caesar determined to hold a council of chiefs while concealing his knowledge of their dealings).",
        "English block quote begins: \"\"We have not sought war with the Roman people,\" they said in effect, \"nor will we refuse battle if attacked. We have come to\" — runs onto f.93.",
        "OCR/print: fn20 superscript repeats the head-word (aedificiīs²⁰) — as printed.",
      ],
    },
    {
      folio: 93,
      image: "IMG_1230",
      footnotes: [{ no: 26, text: "The Gallic War, tr. by H. J. Edwards, p. 191." }],
      notes: [
        "Illustration: \"THE ROMANS GET GRAIN FROM THE GAULS\" (covered wagon, soldiers with grain baskets). Folio interp. between 92/94 (folio corner not in frame).",
        "English block quote carry-over: \"…Gaul unwillingly, driven from our own homes. Either grant us lands in Gaul or allow us to hold the ones we have acquired by conquest.\" — Caesar answered: no peace while they remained in Gaul; men unable to defend their own territories should not seize those of others; no unoccupied lands in Gaul for so large a host. — The envoys: would report to their people and return in three days, asked him not to move his camp nearer. Caesar: could not grant that request; knew they had sent a large cavalry detachment days before to the Ambivariti across the Meuse for booty and corn; supposed they were waiting for this cavalry and sought to interpose delay.²⁶",
        "No Latin text, no W-t-R on this page.",
      ],
    },
    {
      folio: 94,
      image: "IMG_1231",
      heads: [
        "THE ENVOYS RETURN—THEIR PLEA FOR DELAY",
        "CAESAR'S INSTRUCTION TO THE CAVALRY",
        "TREACHERY",
      ],
      latin: [
        {
          text:
            "Hostēs autem, ut prīmum nostrōs equitēs cōnspexērunt, impetū subitō factō nostrōs celeriter perturbāvērunt. Complūrībus",
          runsOnto: "f.95 (\"nostrīs dējectīs…\")",
        },
      ],
      footnotes: [{ no: 27, text: "The Gallic War, tr. by H. J. Edwards, pp. 191 and 193." }],
      notes: [
        "English block quotes — THE ENVOYS RETURN—THEIR PLEA FOR DELAY (deputies met him on the march twelve miles away; besought him not to advance further; asked cavalry sent forward to prevent engagement; opportunity of sending deputies to the Ubii; hope: if Ubii chiefs and senate pledged faith on oath, the Germans would accept Caesar's terms; asked three days; Caesar supposed the pleas aimed at the absent cavalry's return; said he would advance no further than four miles that day, to get water; instructed them to meet him next day with as large a number as they could, that he might take cognisance of their demands).",
        "CAESAR'S INSTRUCTION TO THE CAVALRY — English (commanders with all the cavalry: not to provoke an engagement; if provoked, hold ground until he himself with the army came up nearer).",
        "TREACHERY — English (enemy had no more than eight hundred cavalry — the Meuse party not yet returned; our men, five thousand strong, had nothing to fear; the deputies had left Caesar but a short while before, having asked for a truce that day).²⁷",
        "No W-t-R on this page; no marg. line numbers on the short Latin opener.",
      ],
    },
    {
      folio: 95,
      image: "IMG_1232",
      heads: ["CAESAR'S PLAN", "CAESAR SEIZES AN OPPORTUNITY"],
      latin: [
        {
          text:
            "nostrīs dējectīs, reliquōs in fugam conjēcērunt atque ita perterrītōs ēgērunt ut usque in cōnspectum agminis nostrī fūgerint,²⁸",
          footnoteNos: [28],
          runsOnto: "carry-over from f.94 — sentence join \"Complūrībus|nostrīs\"",
        },
      ],
      footnotes: [
        {
          no: 28,
          text: "The cavalry, of course, was composed of Gallic levies. They had a deep-seated fear of the Germans and it is not surprising that they easily became alarmed.",
        },
        {
          no: 29,
          text:
            "Is this the remark of a propagandist? Is it justified? (See the discussion, pages 96-98.) Bennett comments: \"The circumstances indicate that this charge of treachery is not justified. Caesar is apparently endeavoring to offer an excuse for his own attack upon the Usipetes and Tencteri. The attack of the previous day upon the Roman cavalry could hardly have been deliberately planned; it was rather the sudden act of a few impetuous Germans; otherwise ambassadors would scarcely have ventured to come at all.\" Charles E. Bennett, Caesar's Gallic War (Books I-IV). Allyn and Bacon, 1903, p. 226.",
        },
        { no: 30, text: "The Gallic War, tr. by H. J. Edwards, p. 195." },
      ],
      notes: [
        "English block quote — CAESAR'S PLAN (ought no longer to receive deputies nor accept conditions from tribes that sought peace by guile and treachery then began war; height of madness to wait till enemy's forces increased and cavalry returned; knowing the fickleness of the Gauls, apprehended how much influence the enemy had already acquired over them by a single engagement; no time to form plans should be given them; communicated to the lieutenant-generals and quartermaster-general his purpose not to lose a day in giving battle).",
        "CAESAR SEIZES AN OPPORTUNITY — English block quote (\"Then, most fortunately, a certain thing occurred. The next morning, as treacherous and as hypocritical as ever,²⁹ a large company of Germans, which included all the principal and senior men, came to his quarters, with a double object—to clear themselves (so they alleged) for engaging in a battle the day before contrary to the agreement and to their own request therein, and also by deceit to get what they could in respect of the truce.\"³⁰).",
        "fn29's \"(See the discussion, pages 96-98)\" confirms printed pp. 96–98 = f.96–98.",
      ],
    },
    {
      folio: 96,
      image: "IMG_1233",
      heads: ["CAESAR MOVES AGAINST THE ENEMY", "DISCUSSION"],
      latin: [
        {
          text:
            "Caesar illōs retinērī jussit; ipse omnēs cōpiās ē castrīs dūxit equitātumque agmen sequī jussit.",
          lineNo: 35,
        },
        {
          text:
            "Aciē triplicī īnstructā et celeriter itinere cōnfectō, ad hostium castra subitō pervēnit. Germānī, celeritāte adventūs nostrī et discussū³¹ suōrum perterritī, vehementer perturbābantur. Mīlitēs vērō nostrī, Germānōrum perfidiā³² incitātī, in castra irrūpērunt.³³",
          lineNo: 40,
          footnoteNos: [31, 32, 33],
        },
        {
          text:
            "Quō locō quī celeriter arma capere potuērunt paulisper³⁴ nostrīs restitērunt atque inter carrōs³⁵ impedīmentaquo proelium commisērunt; sed reliqua multitūdō³⁶ puerōrum mulierumque³⁷—nam cum omnibus suīs domō exierant Rhēnumque trānsierant—fugere coepit.",
          lineNo: 45,
          footnoteNos: [34, 35, 36, 37],
        },
        {
          text:
            "Quōs ut īnsequerētur atque interficeret, Caesar equitātum mīsit. Germānī, clāmōre auditō, cum suōs interficī vidērent, armīs abjectīs³⁸ signīsque relictīs, sē ex castrīs ējēcērunt,³⁹ et cum ad cōnfluentem⁴⁰ Mosae⁴¹ et Rhēnī pervēnissent, magnō numerō interfectō, reliquī sē in flūmen jēcērunt atque ibi timōre et vī flūminis periērunt.⁴²",
          lineNo: 50,
          footnoteNos: [38, 39, 40, 41, 42],
        },
        {
          text: "Nostrī ad ūnum omnēs incolumēs⁴³ sē in castra recēpērunt.",
          footnoteNos: [43],
        },
      ],
      footnotes: [
        {
          no: 31,
          text: "discussus, ūs, departure. By seizing those who had come to his camp, Caesar had deprived the Germans of all leadership.",
        },
        { no: 32, text: "perfidia, ae, treachery." },
        { no: 33, text: "inrumpō, inrumpere, inrūpī, inruptus, 3, tr., break in, force a way in." },
        { no: 34, text: "paulisper, adv., a little while." },
        { no: 35, text: "carrus, ī, wagon, cart." },
        { no: 36, text: "multitūdō, multitūdinis, multitude, throng." },
        { no: 37, text: "mulier, mulieris, f., woman." },
        { no: 38, text: "abjiciō, abjicere, abjēcī, abjectus, 3, tr., throw away, throw down." },
        { no: 39, text: "ējiciō, ējicere, ējēcī, ējectus, 3, tr., throw out, hurl out." },
        { no: 40, text: "cōnfluēns, cōnfluentis, f., confluence." },
        { no: 41, text: "Mosa, ae, the Mosa (a river), now called the Meuse." },
        {
          no: 42,
          text: "pereō, perīre, periī, peritum, irreg., intr., perish, die (compound of per and eō).",
        },
        { no: 43, text: "incolumis, e, safe." },
      ],
      notes: [
        "OCR: \"impedīmentaquo\" — enclitic prints with q (expected \"impedīmentaque\"); print as seen, verify from photo.",
        "DISCUSSION — English opens: \"You have now read most of Caesar's own account of the mas-\" — runs onto f.97.",
        "No W-t-R on this page.",
      ],
    },
    {
      folio: 97,
      image: "IMG_1234",
      footnotes: [
        {
          no: 44,
          text: "Suetonius, translated by J. C. Rolfe. Loeb Classical Library, Harvard University Press. Vol. I, p. 33.",
        },
      ],
      notes: [
        "Illustration: \"THE MASSACRE OF THE GERMANS\" (signed by the artist, signature illegible in frame). Folio interp. between 96/98 (folio corner not in frame).",
        "English block carry-over: \"…sacre. He has been careful to give the reasons on which he based his action, for he well knew that political enemies might find here an opportunity to attack him and his policy. But he calmly sets down the facts—his deliberate retention of the German leaders, his determined attack on the camp, the indiscriminate massacre of men, women, and children. Was he justified from a military and diplomatic standpoint? Was he justified from a moral standpoint?\" — Referring to such incidents, Suetonius (a Roman historian writing over a century and a half later, about A.D. 120) says: \"After that he [Caesar] did not let slip any pretext for war, however unjust and dangerous it might be, picking quarrels as well with allied, as with hostile and barbarous nations; so that once the senate decreed that a commission be sent to inquire into the conditions of the Gallic provinces, and some even recommended that Caesar be handed over to the enemy. But as his enterprises prospered, thanksgivings were appointed in his honour oftener and for longer periods than for anyone before his time.\"⁴⁴",
        "No Latin text on this page.",
      ],
    },
    {
      folio: 98,
      image: "IMG_1235",
      footnotes: [
        {
          no: 45,
          text: "T. Rice Holmes, Caesar's Conquest of Gaul. London, Oxford University Press, 1931. p. 74.",
        },
      ],
      notes: [
        "English: T. Rice Holmes, a distinguished modern scholar, also comments on this incident: \"The conduct of Caesar was fiercely condemned by Cato and others in the Roman Senate. The refusal to listen to the explanation of the German chiefs; their detention, contrary, as it appeared, to the law of nations; and then the virtual extermination of an entire people,—these things perhaps shocked sensitive consciences, and certainly gave a handle to political opponents. Cato actually proposed that the perfidious Governor should be given up to the Germans. Caesar pursued his course unmoved. The sacrifice of life was appalling; but it was made once for all. Thoroughly cowed, the Germans thenceforward ceased to disturb the tranquillity of Gaul.\"⁴⁵ Rest of page mostly blank — Story 6 END (90–98).",
        "Right-page sliver confirms Story 7 opens on f.99 (\"7. THE FI[RST INVASION OF BRITAIN]\" + \"CAES[AR CROSSES THE RHINE]\").",
      ],
    },
  ],
  grammarRefs: STORY_6_GRAMMAR_REFS,
  lineCensus:
    "no marg. line numbers on f.90 (short block); 5–30 continuous f.91–92; none f.93–95 (illus/English blocks + short Latin openers); 35–50 continuous f.96. Ftn numbering 1–45 continuous, story-local (photo-read 2026-10-28).",
  specs: [
    {
      id: "sy-s6-vocab",
      kind: "vocab-recall",
      vocabScope: { sectionIds: ["part2-story-6-usipetes"], lemmas: STORY_6_VOCAB_LEMMAS },
      provenance: { book: "latin2", folio: 90 },
    },
    {
      id: "sy-s6-translate-l2e",
      kind: "translate-l2e",
      vocabScope: { sectionIds: ["part2-story-6-usipetes"] },
      params: { frameId: "sy-s6-blocks" },
      provenance: { book: "latin2", folio: 90 },
    },
    {
      id: "sy-s6-gr922",
      kind: "constructions-recall",
      grammarRef: "922",
      vocabScope: { sectionIds: ["part2-story-6-usipetes"] },
      provenance: { book: "latin2", folio: 91 },
    },
  ],
};

/** Story 7's §-refs as printed (fn + W-t-R cites, deduped, print order). */
const STORY_7_GRAMMAR_REFS = [
  "917",
  "883",
  "920",
  "1023",
  "596",
  "542",
  "544",
  "663",
  "665",
  "741",
  "331-332",
  "573",
  "633",
  "360",
  "729",
  "569",
  "561",
  "663-665",
  "919",
  "626",
  "877",
  "731",
  "777",
];

/** Story 7's W-t-R headwords (first form of each entry), in book order. */
const STORY_7_VOCAB_LEMMAS = [
  "aestās",
  "etsī",
  "īnsula",
  "perspiciō",
  "incognitus",
  "nōtus",
  "magnitūdō",
  "multitūdō",
  "praemittō",
  "imperātum",
  "domum",
  "ūnā",
  "nactus",
  "lītus",
  "minimē",
  "ancora",
  "at",
  "subsequor",
  "ob",
  "dēsiliō",
  "studium",
  "decimus",
  "aquila",
  "ūniversī",
  "adorior",
  "subsidium",
  "simul atque",
  "cursus",
  "dēferō",
  "accidit",
  "trānspōrtō",
  "reficiō",
  "colloquor",
  "prōdūcō",
  "rūrsus",
  "clam",
  "discēdō",
  "līberō",
  "aedificium",
  "incolumis",
  "neglegō",
];

// ── Story 7 — 7. THE FIRST INVASION OF BRITAIN (f.99–124) ─────────────────

const STORY_7: Latin2Story = {
  sectionId: "part2-story-7-britain",
  title: "7. THE FIRST INVASION OF BRITAIN",
  folioRange: [99, 124],
  pages: [
    {
      folio: 99,
      image: "IMG_1236",
      heads: [
        "7. THE FIRST INVASION OF BRITAIN",
        "CAESAR CROSSES THE RHINE",
        "HE MARCHES TO THE NORTHERN COAST OF GAUL",
      ],
      footnotes: [
        {
          no: 1,
          text:
            "In World War II engineers of the United States Army built sixty-two bridges across the Rhine to support the American drive into Germany. Of these, five were railroad bridges, forty-six pontoon bridges, and eleven were semi-permanent highway bridges. The average construction time for the railroad bridges was nine days and one hour; for the highway bridges, fourteen days.",
        },
      ],
      notes: [
        "English intro paras (punitive expedition across the Rhine to teach the Germans respect for the decrees of the Senātus Populusque Rōmānus; within ten days engineers constructed a bridge about eight miles north of Coblenz;¹ devastated the fields of the Sugambri; released the Ubii from their overlords the Suebi and gained their friendship; returned to Gaul and destroyed the bridge; the Rhine marked out as the eastern boundary of the imperial province of Gaul — for five centuries the Romans would hold the barbarian advance at the Rhine. // March westward into the land of the Morini to complete preparations for the invasion of Britain; the Britons had aided the Veneti the previous year, in complete sympathy with anti-Roman feeling in Gaul; by conquest or repression Caesar would secure the northern frontier of Gaul, the channel coast).",
        "fn¹ rides the English intro para. No Latin text, no W-t-R on this page.",
      ],
    },
    {
      folio: 100,
      image: "IMG_1237",
      notes: [
        "Full-page map: Britannia + Gallia (Deal/Dover castles, Oceanus Britannicus). Book-attested folio 100 (f.91 fn5 \"See map, page 100\" ✓). No Latin text.",
      ],
    },
    {
      folio: 101,
      image: "IMG_1238",
      heads: ["CAESAR'S REASONS FOR INVADING BRITAIN", "HIS PREPARATIONS"],
      latin: [
        {
          text:
            "Exiguā² parte aestātis reliquā, Caesar, etsī in hīs locīs mātūrae³ sunt hiemēs, tamen in Britanniam proficīscī contendit.⁴ Nam omnibus ferē Gallicīs⁵ bellīs hostibus nostrīs inde missa esse auxilia intellēgēbat. Īnsulam adīre volēbat, genus hominum perspicere, loca, portūs, aditūs⁶ cognōscere,⁷ quae omnia ferē Gallīs erant incognita.",
          lineNo: 5,
          footnoteNos: [2, 3, 4, 5, 6, 7],
        },
        {
          text:
            "Neque enim temere⁸ praeter mercātōrēs Britanniam adit quisquam,⁹ neque hīs ipsīs nōtum est quidquam⁹ praeter ōram maritimam atque eās regiōnēs quae sunt contrā Galliam.",
          footnoteNos: [8, 9, 9],
        },
        {
          text:
            "Itaque, vocātīs ad sē undique mercātōribus, neque quanta esset",
          lineNo: 10,
          runsOnto: "f.102 (\"īnsulae magnitūdō…\")",
        },
      ],
      wordsToRemember: [
        { latin: "aestās, aestātis", english: "summer" },
        { latin: "etsī", english: "although", type: "conj." },
        { latin: "īnsula, ae", english: "island" },
        {
          latin: "perspiciō, perspicere, perspexī, perspectus",
          english: "inspect, perceive, learn",
          type: "3, tr.",
        },
        { latin: "incognitus, a, um", english: "w. dat., unknown (in + cognōscō)" },
        { latin: "nōtus, a, um", english: "w. dat., known" },
      ],
      footnotes: [
        { no: 2, text: "exiguus, a, um, small." },
        { no: 3, text: "mātūrus, a, um, early." },
        {
          no: 4,
          text:
            "There have since been many invasions and attempted invasions of England. Angles, Saxons, and Danes landed on its coast. In 1588 the Spanish Armada approached England; in 1805 Napoleon was planning to cross the channel; in 1942 Hitler's Blitz reached the channel and poised there threateningly.",
        },
        { no: 5, text: "Gallicus, a, um, Gallic." },
        { no: 6, text: "aditus, ūs, approach." },
        {
          no: 7,
          text:
            "Britain at this time was an unknown land to the Romans. Tin was mined there and imported by the Romans, but beyond that they knew very little of the island itself. Caesar's purpose in this first visit was rather to obtain information than to make a permanent occupation, for not enough of the summer remained to conduct a full-scale campaign.",
        },
        { no: 8, text: "temere, adv., without good reason." },
        { no: 9, text: "quisquam, quidquam, anyone, anything." },
      ],
      notes: [
        "Left-edge sliver = f.100 map (GALLIA vertical, Liger flumen).",
        "First Latin block; marg. census starts here (5).",
      ],
    },
    {
      folio: 102,
      image: "IMG_1239",
      heads: ["AN EXCHANGE OF ENVOYS"],
      latin: [
        {
          text:
            "īnsulae magnitūdō, neque quae aut quantae nātiōnēs incolerent neque quem ūsum bellī habērent, neque quī essent ad majōrem nāvium multitūdinem idōneī portūs, reperīre poterat.¹⁰ Itaque Gājum Volusēnum¹¹ quī haec cognōsceret cum nāvī longā praemīsit. Huic mandāvit ut, explōrātīs omnibus rēbus, ad sē quam prīmum¹² reverterētur.",
          lineNo: 15,
          footnoteNos: [10, 11, 12],
          runsOnto: "carry-over from f.101 — join \"neque quanta esset | īnsulae magnitūdō\"",
        },
        {
          text:
            "Ipse cum omnibus cōpiīs in Morinōs¹³ profectus est; inde enim erat brevissimus in Britanniam trajèctus.¹⁴ Hūc¹⁵ nāvēs undique ex fīnitimīs regiōnibus et classem quam superiōre aestāte fēcerat¹⁶",
          lineNo: 20,
          footnoteNos: [13, 14, 15, 16],
          runsOnto: "f.103 (\"jubet convenīre.\")",
        },
        {
          text:
            "Interim cōnsiliō ējus cognitō et per mercātōrēs Britannīs nuntiātō, ā complūrībus īnsulae cīvitātibus ad eum lēgātī vēnērunt,",
          runsOnto: "f.103 (\"quī pollicērentur…\")",
        },
      ],
      wordsToRemember: [
        { latin: "magnitūdō, magnitūdinis", english: "size, extent (cf. magnus)" },
        {
          latin: "multitūdō, multitūdinis",
          english: "great number, multitude, common people (cf. multus)",
        },
        {
          latin: "praemittō, praemittere, praemīsī, praemissus",
          english: "send ahead, send in advance",
          type: "3, tr.",
        },
      ],
      footnotes: [
        {
          no: 10,
          text:
            "World War II saw the most elaborate development of landing operations. In principle the preparations required remain the same—men and supplies, means of transportation, knowledge of weather and terrain. In 1944, 125,000,000 detail maps of France were printed for the Allied invasion. For months before D Day experts studied every available map, photograph, and description of the French coast. Caesar had far fewer sources of information, but he had the same needs and objectives.",
        },
        {
          no: 11,
          text:
            "Gājus (ī) Volusēnus (ī), Gaius Volusenus, a tribune, highly regarded by Caesar for his courage and his intelligence. (Hereafter proper names will not be repeated in the footnotes within a section.)",
        },
        { no: 12, text: "quam prīmum: as soon as possible." },
        { no: 13, text: "Morinī, Morinōrum, the Morini (mōr ĭn ī)." },
        { no: 14, text: "trajèctus, ūs, crossing, passage." },
        {
          no: 15,
          text:
            "hūc, adv., hither, to this place. This was a harbor among the Morini, probably Wissant, which was used during the Middle Ages but is now filled with sand.",
        },
        { no: 16, text: "quam . . . fēcerat; i.e., for the war with the Veneti." },
      ],
    },
    {
      folio: 103,
      image: "IMG_1240",
      heads: ["FINAL PREPARATIONS"],
      latin: [
        {
          text:
            "quī pollicērentur sē obsidēs datūrōs atque imperāta populī Rōmānī factūrōs esse. Quibus audītīs, līberāliter¹⁷ pollicitus hortātusque ut in eā sententiā permanērent, eōs domum remīsit, et ūnā cum eīs mīsit Commium,¹⁸ cūjus et virtūtem et cōnsilium probābat,¹⁹ et quem sibi fidēlem²⁰ esse arbitrābātur, cūjusque auctōritās in hīs regiōnibus amplissima erat. Huic imperāvit ut adīret quās posset cīvitātēs et hortārētur ut populī Rōmānī fidem sequerentur, sēque²¹ celeriter eō ventūrum nuntiāret.",
          footnoteNos: [17, 18, 19, 20, 21],
          marginalLines: [25, 30],
          runsOnto: "carry-over from f.102 — join \"lēgātī vēnērunt, | quī pollicērentur\"",
        },
        {
          text:
            "Volusēnus, perspectīs²² regiōnibus omnibus, quīntō²³ diē ad Caesarem revertitur, quaeque ibi perspexisset refert.",
          footnoteNos: [22, 23],
        },
      ],
      wordsToRemember: [
        { latin: "imperātum, ī", english: "order, command" },
        { latin: "domum", english: "(to) home (acc. of domus; Gr. 917)" },
        { latin: "ūnā", english: "along with, together", type: "adv." },
      ],
      footnotes: [
        { no: 17, text: "līberāliter, adv., generously, freely." },
        {
          no: 18,
          text:
            "Commius, ī, Commius, a chief of the Atrebates. Caesar had made him king of the Atrebates after the subjugation of that tribe.",
        },
        { no: 19, text: "probō, 1, tr., consider good, approve." },
        { no: 20, text: "fidēlis, e; w. dat., faithful." },
        { no: 21, text: "sē; refers back to the subject of imperāvit." },
        {
          no: 22,
          text:
            "Volusenus, of course, did not land but observed what he could while skirting the shore.",
        },
        { no: 23, text: "quīntus, a, um, fifth." },
      ],
      notes: [
        "English block quote (Caesar regards the Morini envoys' apology as most opportune — no wish to leave an enemy in his rear; no means of undertaking a campaign owing to the time of year; did not think it wise to postpone his expedi- [runs onto f.105]).",
      ],
    },
    {
      folio: 104,
      image: "IMG_1241",
      notes: [
        "Full-page illus: \"A ROMAN WAR FLEET READY TO SAIL\" (Pictures, Inc.); folio interp. between 103/105. No Latin text.",
      ],
    },
    {
      folio: 105,
      image: "IMG_1242",
      heads: ["THE TASK FORCE SAILS"],
      latin: [
        {
          text:
            "Reliquum exercitum Quīntō Titūriō Sabinō²⁶ et Lūciō Aurunculējō Cottae,²⁷ lēgātīs, in Menapiōs²⁸ atque in eōs pāgōs²⁹ Morinōrum ā quibus ad eum lēgātī nōn vēnerant, dūcendum³⁰ dedit. Pūblium Sulpicium Rūfum,³¹ lēgātum, cum eō praesidiō quod satis esse arbitrābātur portum tenēre jussit.",
          lineNo: 35,
          footnoteNos: [26, 27, 28, 29, 30, 31],
        },
        {
          text: "Hīs cōnstitūtīs rēbus, nactus idōneam ad nāvigandum tem-",
          runsOnto: "f.106 (\"pestātem, tertiā ferē vigiliā…\")",
        },
      ],
      wordsToRemember: [
        {
          latin: "nactus, a, um",
          english:
            "having obtained possession of, having met with, having found (perfect participle of nancīscor)",
        },
      ],
      footnotes: [
        {
          no: 24,
          text:
            "Napoleon had collected 2,432 vessels for his proposed attack on England. In the American sector of the Normandy invasion in World War II, 2,451 vessels were employed.",
        },
        {
          no: 25,
          text:
            "Caesar's Commentaries on the Gallic War, translated by T. Rice Holmes. London, Macmillan, 1908. pp. 113-114.",
        },
        { no: 26, text: "Quīntus (ī) Titūrius (ī) Sabīnus (ī), Quintus Titurius Sabinus." },
        {
          no: 27,
          text: "Lūcius (ī) Aurunculējus (ī) Cotta (ae), Lucius Aurunculeius Cotta.",
        },
        { no: 28, text: "Menapiī, Menapiōrum, the Menapii (mē nā'pī ī)." },
        { no: 29, text: "pāgus, ī, village, district." },
        {
          no: 30,
          text:
            "dūcendum; agrees with exercitum (lit.: to be led). In English we usually say to lead. See Gr. 883.",
          grammarRefs: ["883"],
        },
        { no: 31, text: "Pūblius (ī) Sulpicius (ī) Rūfus (ī), Publius Sulpicius Rufus." },
      ],
      notes: [
        "English carry-over (f.104's quote tail: …tion to Britain for trivialities. Accordingly he ordered the envoys to furnish a large number of hostages, and on their arrival admitted the Morini to terms.)",
        "Left-edge sliver = f.104 plate (fleet photo, rotated). j-orthography: Aurunculējus = book-own.",
      ],
    },
    {
      folio: 106,
      image: "IMG_1243",
      latin: [
        {
          text:
            "pestātem, tertiā ferē vigiliā nāvēs solvit,³² equitēsque in ulteriōrem portum prōgredī et nāvēs cōnscendere³³ et sē sequī jussit.",
          lineNo: 40,
          footnoteNos: [32, 33],
          runsOnto: "carry-over from f.105 — join \"tem- | pestātem\"",
        },
        {
          text:
            "Ā quibus cum paulō tardius³⁴ esset administrātum, ipse, hōrā diēī circiter quārtā,³⁵ cum prīmīs nāvibus ad Britanniam pervēnit atque ibi in omnibus collibus³⁶ īnstructās hostium cōpiās armātās³⁷ cōnspexit. Cūjus locī haec erat nātūra atque ita montibus angustē³⁸ mare continēbātur ut ex locīs superiōribus in lītus tēla conjicī possent. Hunc ad ēgrediendum minimē idōneum locum arbitrātus, dum reliquae nāvēs eō convenīrent,³⁹ ad hōram nōnam⁴⁰ in ancorīs exspectāvit.",
          lineNo: 45,
          footnoteNos: [34, 35, 36, 37, 38, 39, 40],
        },
        {
          text:
            "Interim, lēgātīs tribūnīsque mīlitum convocātīs, et quae ex Volusēnō cognōvisset et quae fierī vellet ostendit, monuitque ut ad nūtum⁴¹ et ad tempus omnēs rēs ab eīs administrārentur. Hīs",
          footnoteNos: [41],
          marginalLines: [50],
          runsOnto: "f.107 (\"dīmissīs, et ventum et aestum…\")",
        },
      ],
      wordsToRemember: [
        { latin: "lītus, litoris", english: "seashore, shore, beach", gender: "n." },
        { latin: "minimē", english: "very little, by no means, not at all (cf. minimus)", type: "adv." },
        { latin: "ancora, ae", english: "anchor; in ancoris: at anchor" },
      ],
      footnotes: [
        {
          no: 32,
          text:
            "solvō, solvere, solvī, solūtus, 3, tr., loosen, untie; w. nāvēs, set sail, put to sea.",
        },
        {
          no: 33,
          text:
            "cōnscendō, cōnscendere, cōnscendī, cōnscēnsus, 3, tr., climb, board, go on board.",
        },
        {
          no: 34,
          text:
            "tardius, comp. adv., slower, too slow, rather slow. They were too slow to take advantage of the favorable wind and were delayed three days.",
        },
        {
          no: 35,
          text:
            "hōrā quārtā; ablative of time when, Gr. 920. At this season the fourth hour of the day began about 8:30 A.M. and ended after 9:30 A.M.",
          grammarRefs: ["920"],
        },
        { no: 36, text: "The famous chalk cliffs of Dover." },
        { no: 37, text: "armō, 1, tr., arm, equip." },
        { no: 38, text: "angustē, adv., narrowly." },
        { no: 39, text: "dum . . . convenīrent: until . . . should come together." },
        {
          no: 40,
          text:
            "nōnus, a, um, ninth. Hōra diēī nōna was about 3:00 P.M.",
        },
        {
          no: 41,
          text:
            "nūtus, ūs, nod (of command); ad nūtum et ad tempus: smartly and at the right time (T. Rice Holmes). The development of a landing operation was so uncertain that preliminary orders could not be given to cover details. Commands would have to be adapted to each emergency, and it was imperative that they be carried out precisely.",
        },
      ],
    },
    {
      folio: 107,
      image: "IMG_1244",
      heads: ["DIFFICULTIES OF THE LANDING"],
      latin: [
        {
          text:
            "dīmissīs, et ventum et aestum⁴² ūnō tempore nactus secundum, datō signō et sublātīs ancorīs, circiter mīlia passuum septem⁴³ ab eō locō prōgressus,⁴⁴ apertō ac plānō⁴⁵ lītore nāvēs cōnstituit.⁴⁶ At barbarī, cōnsiliō Rōmānōrum cognitō, praemissō equitātū et essedāriīs,⁴⁷ quō genere⁴⁸ in proeliīs ūtī cōnsuērunt,⁴⁹ reliquīs cōpiīs subsequūtī, nostrōs nāvibus ēgredī prohibēbant.",
          lineNo: 55,
          footnoteNos: [42, 43, 44, 45, 46, 47, 48, 49],
          runsOnto: "carry-over from f.106",
        },
        {
          text:
            "Erat ob hās causās summa difficultās, quod nāvēs propter magnitūdinem nisī⁵⁰ in altō⁵¹ cōnstituī nōn poterant, mīlitibus autem ignōtīs⁵² locīs,⁵³ impedītīs manibus, magnō et gravī onere⁵³ armōrum oppressīs,⁵⁴ simul⁵⁵ et dē nāvibus dēsiliendum et in flucti-",
          lineNo: 60,
          footnoteNos: [50, 51, 52, 53, 53, 54, 55],
          runsOnto: "f.109 (\"bus⁵⁶ cōnsistendum…\")",
        },
      ],
      wordsToRemember: [
        { latin: "at", english: "but", type: "conj." },
        {
          latin: "subsequor, subsequī, subsecūtus sum",
          english: "follow closely, follow up, follow on",
          type: "3, tr.",
        },
        { latin: "ob", english: "on account of, for", type: "prep. w. acc." },
        {
          latin: "dēsiliō, dēsilīre, dēsiluī, dēsultum",
          english: "leap down",
          type: "4, intr.",
        },
      ],
      footnotes: [
        { no: 42, text: "aestus, ūs, tide." },
        { no: 43, text: "septem, seven." },
        {
          no: 44,
          text: "Caesar sailed northeast and landed between Walmer Castle and Deal Castle.",
        },
        { no: 45, text: "plānus, a, um, level, \"even-shelving.\"" },
        { no: 46, text: "Probably about 5:00 P.M." },
        { no: 47, text: "essedārius, ī, soldier fighting from a chariot, a charioteer." },
        {
          no: 48,
          text:
            "quō genere: a kind of troops which; a kind of warriors whom (T. Rice Holmes).",
        },
        { no: 49, text: "cōnsuērunt; shortened form for cōnsuēvērunt, Gr. 1023.", grammarRefs: ["1023"] },
        { no: 50, text: "nisi, adv., except." },
        { no: 51, text: "altum, ī, the deep (i.e., water)." },
        { no: 52, text: "ignōtus, a, um; w. dat., unknown." },
        { no: 53, text: "onus, oneris, n., burden." },
        {
          no: 54,
          text: "opprimō, opprimere, oppressī, oppressus, 3, tr., weigh with, weigh down.",
        },
        { no: 55, text: "simul, adv., at the same time." },
      ],
    },
    {
      folio: 108,
      image: "IMG_1245",
      notes: [
        "Full-page illus: \"CAESAR INVADING BRITAIN\" (Historical Pictures Service); folio interp. between 107/109. No Latin text.",
      ],
    },
    {
      folio: 109,
      image: "IMG_1246",
      latin: [
        {
          text:
            "bus⁵⁶ cōnsistendum et cum hostibus erat pugnandum, cum⁵⁷ illī aut ex āridō⁵⁸ aut paulum⁵⁹ in aquam⁶⁰ prōgressī, omnibus membrīs⁶¹ expedītīs,⁶² nōtissimīs locīs, audācter⁶³ tēla conjicerent et equōs⁶⁴ īnsuēfactōs⁶⁵ incitārent. Quibus rēbus nostrī perterritī,⁶⁵ atque hūjus omnīnō generis pugnae imperitī,⁶⁶ nōn eādem alacritāte⁶⁷ ac studiō quō in pedestribus⁶⁸ ūtī proeliīs cōnsuērant⁶⁹ ūtēbantur.",
          footnoteNos: [56, 57, 58, 59, 60, 61, 62, 63, 64, 65, 65, 66, 67, 68, 69],
          runsOnto: "carry-over from f.107 — join \"in flucti- | bus⁵⁶\"",
        },
      ],
      wordsToRemember: [
        {
          latin: "studium, ī",
          english: "zeal, eagerness, desire, devotion, occupation (cf. studeō)",
        },
      ],
      footnotes: [
        { no: 56, text: "fluctus, ūs, wave, surf." },
        {
          no: 57,
          text:
            "cum, while. There is an idea of although and of circumstance; hence the subjunctive, Gr. 596.",
          grammarRefs: ["596"],
        },
        { no: 58, text: "āridum, ī, dry (land)." },
        { no: 59, text: "paulum, adv., a little way." },
        { no: 60, text: "aqua, ae, water." },
        { no: 61, text: "membrum, ī, member (of the body)." },
        { no: 62, text: "expedītus, a, um, unimpeded." },
        { no: 63, text: "audācter, adv., boldly." },
        { no: 64, text: "equus, ī, horse." },
        {
          no: 65,
          text:
            "īnsuēfactus, a, um, trained. The horses of the Britons were trained to enter the surf.",
        },
        { no: 66, text: "imperītus, a, um; w. gen., unskilled in." },
        { no: 67, text: "alacritās, alacritātis, eagerness, ardor." },
        { no: 68, text: "pedestris, pedestris, pedestre, on foot, infantry." },
        { no: 69, text: "cōnsuērant; shortened form for cōnsuēverant." },
      ],
      notes: [
        "OCR: second \"perterritī,⁶⁵\" — superscript prints as ⁶⁵ but fn65 = īnsuēfactus (already used above); likely intended ⁶⁶ (imperītus follows on the same line); verify at capture. Print as seen.",
        "English block quote (Caesar orders the galleys to sheer off, row hard and range alongside the enemy's flank, slingers/archers/artillery to shoot from their decks; the natives alarmed by the build of the ships, the motion of the [runs onto f.110]).",
        "No marg. line numbers on this page (Latin block continues from f.107's 60).",
      ],
    },
    {
      folio: 110,
      image: "IMG_1247",
      heads: ["A HERO LEADS THE WAY"],
      latin: [
        {
          text:
            "Atque, nostrīs mīlitibus cūnctantibus,⁷¹ maximē propter altitūdinem maris, quī decimae legiōnis aquilam ferēbat, obtestātus⁷² deōs ut ea rēs legiōnī fēlīciter⁷³ evenīret,⁷⁴ \"Dēsilīte,\" inquit, \"mīlitēs, nisī⁷⁵ vultīs aquilam hostibus prōdere;⁷⁶ ego certē⁷⁷ meum reī pūblicae atque imperātōrī officium praestiterō.\"⁷⁸",
          lineNo: 70,
          footnoteNos: [71, 72, 73, 74, 75, 76, 77, 78],
        },
        {
          text:
            "Cum hōc vōce magnā dīxisset, sē ex nāvī projēcit atque in hostēs aquilam ferre coepit. Tum nostrī cohortātī inter sē nē tantum fieret dēdecus,⁷⁹ ūniversī⁷⁹ ex nāvī dēsiluērunt. Hōs aliī, cum ex proximīs nāvibus cōnspexissent, subsecūtī hostibus appropinquāvērunt.",
          lineNo: 75,
          footnoteNos: [79, 79],
        },
      ],
      wordsToRemember: [
        { latin: "decimus, a, um", english: "tenth" },
        {
          latin: "aquila, ae",
          english: "eagle, standard (since the chief standard of a legion was the image of an eagle)",
        },
        { latin: "ūniversī, ae, a", english: "all together, all" },
      ],
      footnotes: [
        {
          no: 70,
          text: "Caesar's Commentaries on the Gallic War, tr. by T. Rice Holmes, p. 116.",
        },
        { no: 71, text: "cūnctor, 1, intr., hesitate." },
        { no: 72, text: "obtestor, 1, tr., call upon." },
        { no: 73, text: "fēlīciter, adv., successfully." },
        { no: 74, text: "ēveniō, ēvenīre, ēvēnī, ēventum, 4, intr., come out, turn out." },
        { no: 75, text: "nisī, conj., unless." },
        { no: 76, text: "prōdō, prōdere, prōdidī, prōditus, 3, tr., betray, give up." },
        { no: 77, text: "certē, adv., certainly." },
        {
          no: 78,
          text:
            "praestō, praestāre, praestitī, praestātus, 1, tr., display, perform, discharge; praestiterō (future perfect): I shall have discharged.",
        },
        { no: 79, text: "dēdecus, dēdecoris, n., disgrace." },
      ],
      notes: [
        "English carry-over (…oars, and the strangeness of the artillery, stood still, and then drew back a little.⁷⁰).",
        "OCR: \"ūniversī⁷⁹\" — superscript looks doubled with the preceding dēdecus,⁷⁹; fn79 = dēdecus only; verify whether ūniversī carries a superscript at capture. Print as seen.",
      ],
    },
    {
      folio: 111,
      image: "IMG_1248",
      heads: ["A DESPERATE STRUGGLE IN THE SURF", "A LANDING IS EFFECTED"],
      latin: [
        {
          text:
            "Pugnātum est ab utrīsque ācriter. Nostrī tamen, quod neque ōrdinēs servāre neque fīrmiter⁸⁰ īnsistere⁸¹ neque signa subsequī poterant, vehementer perturbābantur. Hostēs vērō, nōtīs omnibus vadīs, ubi⁸² ex lītore aliquōs⁸³ singulārēs⁸⁴ ex nāvī ēgredientēs cōnspexerant, incitātīs equīs,⁸⁵ impedītōs adoriēbantur, plūrēs paucōs circumstistēbant,⁸⁶ aliī ab latere apertō in ūniversōs tēla conjiciēbant.",
          lineNo: 80,
          footnoteNos: [80, 81, 82, 83, 84, 85, 86],
        },
        {
          text:
            "Quod cum animadvertisset Caesar, scaphās⁸⁷ longārum nāvium et speculātōria nāvigia⁸⁸ mīlitibus complērī jussit, et quōs labōrantēs⁸⁹ cōnspexerat hīs subsidia mittēbat.",
          lineNo: 85,
          footnoteNos: [87, 88, 89],
        },
        {
          text:
            "Nostrī, simul atque in āridō⁹⁰ constituērunt, in hostēs impetum fēcērunt atque eōs in fugam dedērunt, neque longius sequī",
          footnoteNos: [90],
          runsOnto: "f.113 (\"potuērunt quod equitēs…\")",
        },
      ],
      wordsToRemember: [
        {
          latin: "adorior, adorīrī, adortus sum",
          english: "rise against, assail, attack",
          type: "4, tr.",
        },
        { latin: "subsidium, ī", english: "reserves, help, aid" },
        { latin: "simul atque", english: "as soon as", type: "conj." },
      ],
      footnotes: [
        { no: 80, text: "fīrmiter, adv., firmly." },
        {
          no: 81,
          text:
            "īnsistō, īnsistere, īnstitī, 3, intr., take a stand, maintain a footing. It was difficult to get a firm footing in the surf.",
        },
        {
          no: 82,
          text:
            "ubi, conj., whenever. (The tenses—imperfect in the main clause, circumstistēbant and conjiciēbant, and pluperfect in the subordinate clause, cōnspexerant—show that ubi is used here of repeated action, Gr. 542, 544.)",
          grammarRefs: ["542", "544"],
        },
        { no: 83, text: "aliquis, aliquid, anyone, anything." },
        { no: 84, text: "singulāris, e, alone, one by one." },
        { no: 85, text: "equus, ī, horse." },
        {
          no: 86,
          text: "circumsistō, circumsistere, circumstitī, 3, tr., surround, hem in.",
        },
        { no: 87, text: "scapha, ae, skiff." },
        { no: 88, text: "nāvigium (ī) speculātōrium (ī), scouting boats." },
        { no: 89, text: "labōrō, 1, intr., toil, am troubled, am hard pressed." },
        { no: 90, text: "āridum, ī, dry (land)." },
      ],
      notes: [
        "OCR: \"circumstistēbant\" prints with double t (fn86 head = circumsistō, expected \"circumsistēbant\"); print as seen, verify from photo.",
      ],
    },
    {
      folio: 112,
      image: "IMG_1249",
      notes: [
        "Full-page illus: \"A ROMAN NAVAL BATTLE\" (Culver Service), rotated 90° landscape shot; folio interp. between 111/113. No Latin text.",
      ],
    },
    {
      folio: 113,
      image: "IMG_1250",
      heads: ["PEACE"],
      latin: [
        {
          text:
            "potuērunt quod equitēs cursum tenēre atque īnsulam capere nōn potuerant.⁹¹ Hōc ūnum ad prīstinam⁹² fortūnam Caesarī dēfuit.",
          lineNo: 90,
          footnoteNos: [91, 92],
          runsOnto: "carry-over from f.111 — join \"neque longius sequī | potuērunt\"",
        },
        {
          text:
            "Hostēs, proeliō superātī, simul atque sē ex fugā recēpērunt, statim ad Caesarem lēgātōs dē pāce mīsērunt; sē obsidēs datūrōs quaeque imperāvisset⁹³ factūrōs esse pollicītī sunt. Ūnā cum hīs lēgātīs Commius vēnit, quem suprā dēmōnstrāveram ā Caesare in Britanniam praemissum esse. Hunc illī ē nāvī ēgressum, cum ad eōs Caesaris mandāta⁹⁴ dēferret, cēperant atque in vincula⁹⁵ conjēcerant; tum, proeliō factō, remīsērunt.",
          lineNo: 95,
          footnoteNos: [93, 94, 95],
        },
        {
          text:
            "In petendā pāce ējus reī culpam⁹⁶ in multitūdinem contulērunt⁹⁷ et propter imprūdentiam⁹⁸ ut sibi ignōscerētur⁹⁹ petīvērunt. Caesar, questus¹⁰⁰",
          lineNo: 100,
          footnoteNos: [96, 97, 98, 99, 100],
          runsOnto: "f.114 (\"quod,¹⁰¹ cum ultrō…\")",
        },
      ],
      wordsToRemember: [
        {
          latin: "cursus, ūs",
          english: "running, course, career, passage",
        },
        {
          latin: "dēferō, dēferre, dētulī, dēlātus",
          english: "bring from, bring down, carry, report, refer",
          type: "irreg., tr.",
        },
      ],
      footnotes: [
        {
          no: 91,
          text:
            "Caesar had ordered the cavalry to embark at a different port. They had failed to leave when the wind was favorable and were delayed three days.",
        },
        { no: 92, text: "prīstinus, a, um, former." },
        {
          no: 93,
          text:
            "imperāvisset; subjunctive in a subordinate clause in indirect discourse, Gr. 663, 665.",
          grammarRefs: ["663", "665"],
        },
        {
          no: 94,
          text:
            "mandātum, ī, command, order (neuter singular of mandātus—from mandō, 1, tr., order—used as a noun).",
        },
        { no: 95, text: "vinculum, ī, chain." },
        { no: 96, text: "culpa, ae, blame, fault." },
        {
          no: 97,
          text:
            "culpam . . . contulērunt: they laid the blame upon the rabble (T. Rice Holmes).",
        },
        { no: 98, text: "imprūdentia, ae, ignorance, indiscretion." },
        {
          no: 99,
          text:
            "ignōscō, ignōscere, ignōvī, ignōtum, 3, intr.; w. dat., forgive, pardon. Here used impersonally, Gr. 741; 331-332.",
          grammarRefs: ["741", "331-332"],
        },
        { no: 100, text: "queror, querī, questus sum, 3, tr. and intr., complain." },
      ],
      notes: [
        "Left-edge sliver = f.112 plate (naval battle, rotated).",
      ],
    },
    {
      folio: 114,
      image: "IMG_1251",
      heads: ["THE CAVALRY TRANSPORTS AGAIN ATTEMPT TO REACH BRITAIN"],
      latin: [
        {
          text:
            "quod,¹⁰¹ cum ultrō¹⁰² in Galliam lēgātīs missīs pācem ā sē petīvissent, bellum sine causā intulissent, sē eīs ignōscere¹⁰³ dīxit obsidēsque imperāvit; quōrum illī partem statim dedērunt, partem ex longinquiōribus¹⁰⁴ locīs arcessitam paucīs diēbus sēsē datūrōs dīxērunt. Intereā suōs revertī in agrōs jussērunt, principēsque undique convenīre et sē cīvitātēsque suās Caesarī commendāre¹⁰⁵ coepērunt.",
          footnoteNos: [101, 102, 103, 104, 105],
          marginalLines: [105],
          runsOnto: "carry-over from f.113 — join \"Caesar, questus¹⁰⁰ | quod,¹⁰¹\"",
        },
        {
          text:
            "Hīs rēbus pāce cōnfīrmātā, post diem quārtum quam¹⁰⁶ est in Britanniam ventum, nāvēs duodēvīgintī,¹⁰⁷ dē quibus suprā dēmōnstrātum est, quae equitēs sustulerant, ex superiōre portū lēnī¹⁰⁸ ventō nāvēs solvērunt.¹⁰⁹",
          lineNo: 110,
          footnoteNos: [106, 107, 108, 109],
        },
        {
          text:
            "Quae cum appropinquārent Britanniae et ex castrīs vidērentur, tanta tempestās subitō orta est, ut ūlla eārum cursum tenēre posset, sed aliae eōdem¹¹⁰ unde erant profectae referrentur, aliae ad inferiōrem¹¹¹ partem īnsulae, quae est propius¹¹² sōlīs occāsum, magnō suō cum perīculō dējicerentur; quae tamen, ancorīs jactīs, cum fluctibus¹¹³ complērentur, necessāriō¹¹⁴ continentem¹¹⁵ petīvērunt.",
          footnoteNos: [110, 111, 112, 113, 114, 115],
          marginalLines: [115],
        },
      ],
      footnotes: [
        {
          no: 101,
          text:
            "quod, conj., because; causal clause giving Caesar's reason; hence the subjunctive, Gr. 573.",
          grammarRefs: ["573"],
        },
        { no: 102, text: "ultrō, adv., of one's own accord, voluntarily, spontaneously." },
        {
          no: 103,
          text: "ignōscō, ignōscere, ignōvī, ignōtum, 3, intr.; w. dat., forgive, pardon.",
        },
        { no: 104, text: "longinquus, a, um, distant, remote." },
        { no: 105, text: "commendō, 1, tr., entrust, surrender." },
        { no: 106, text: "post diem quārtum quam = diē quārtō postquam." },
        { no: 107, text: "duodēvīgintī, eighteen." },
        { no: 108, text: "lēnis, e, gentle, smooth." },
        {
          no: 109,
          text:
            "solvō, solvere, solvī, solūtus, 3, tr., loosen; w. nāvēs, set sail, put to sea.",
        },
        { no: 110, text: "eōdem, adv., to the same place." },
        { no: 111, text: "īnferior, īnferius, lower." },
        { no: 112, text: "propius, prep. w. acc., nearer." },
        { no: 113, text: "fluctus, ūs, wave." },
        { no: 114, text: "necessāriō, adv., necessarily, of necessity." },
        { no: 115, text: "continēns, continentis, f., the continent." },
      ],
      notes: [
        "No W-t-R block on this page.",
      ],
    },
    {
      folio: 115,
      image: "IMG_1252",
      heads: ["A DISASTROUS STORM"],
      latin: [
        {
          text:
            "Eādem nocte accidit ut esset lūna¹¹⁶ plēna, quī diēs¹¹⁷ maritimōs¹¹⁸ aestūs¹¹⁹ maximōs in Ōceanō efficere cōnsuēvit, nostrīsque id erat incognitum.",
          lineNo: 120,
          footnoteNos: [116, 117, 118, 119],
        },
        {
          text: "Neque enim nāvēs erant aliae quibus in Galliam trānspōrtārī",
          runsOnto: "f.117 (\"possent,¹²¹ et omnia deerant…\")",
        },
      ],
      wordsToRemember: [
        {
          latin: "accidit, accidere, accidit",
          english: "it happens; ut (ut nōn)",
          type: "3, intr.",
        },
        { latin: "trānspōrtō", english: "transport", type: "1, tr." },
      ],
      footnotes: [
        { no: 116, text: "lūna, ae, moon." },
        {
          no: 117,
          text:
            "quī diēs; i.e., the day of the full moon. There was a full moon in 55 B.C. on the night of August 30.",
        },
        { no: 118, text: "maritimus a, um, of the sea, maritime." },
        {
          no: 119,
          text:
            "aestus, ūs, tide. The Romans were accustomed to the mild inland sea, their own Mediterranean, where the tides rise only a few inches. They were quite unused to the aestūs maximī and the fierce storms of the Atlantic. The average rise and fall of the tide at Deal is put at about sixteen feet. The Roman ships, built for the conditions in the Mediterranean were, as we have seen in the war with the Veneti, unsuited to the Atlantic and quite different from the ships of these regions.",
        },
        {
          no: 120,
          text:
            "Caesar's Commentaries on the Gallic War, tr. by T. Rice Holmes. p. 119. Storms have ever since been important factors in operations around the English Channel. The Spanish Armada was dispersed and almost annihilated by storms in the summer of 1588. Stormy weather discouraged Napoleon in his invasion plan. Between June 19 and 22, 1944 a violent storm broke on the American bridgehead at Omaha Beach in France. The artificial harbor was heavily damaged and, in the course of the storm, eighty-two vessels were lost.",
        },
      ],
      notes: [
        "English block quote (the galleys drawn up on dry land waterlogged; transports at anchor damaged; several ships wrecked; the rest useless by loss of rigging, anchors and fittings; the whole army seized by panic¹²⁰).",
      ],
    },
    {
      folio: 116,
      image: "IMG_1253",
      notes: [
        "Full-page illus: \"THE ROMAN CAMP BY NIGHT\" (Produzione Consorzio Scipione S.A.), rotated 90° landscape shot; folio interp. between 115/117. No Latin text.",
      ],
    },
    {
      folio: 117,
      image: "IMG_1254",
      heads: ["THE BRITONS PLAN A REBELLION"],
      latin: [
        {
          text:
            "possent,¹²¹ et omnia deerant quae ad reficiendās nāvēs erant ūtilia et frūmentum in hīs locīs in hiemem¹²² prōvīsum¹²³ nōn erat.",
          footnoteNos: [121, 122, 123],
          runsOnto: "carry-over from f.115 — join \"trānspōrtārī | possent,¹²¹\"",
        },
        {
          text:
            "Quibus rēbus cognitīs, principēs Britanniae, quī post proelium ad Caesarem convēnerant, inter sē colloctūtī, cum et equitēs et nāvēs et frūmentum Rōmānīs deesse intellēgerent, et paucitātem¹²⁴ mīlitum ex castrōrum exīguitāte¹²⁵ cognōscerent (etiam angustiōra quod sine impedimentīs Caesar legiōnēs trānsportāverat), cōnstituērunt, rebellione¹²⁶ factā, commeātū¹²⁷ nostrōs prohibēre, et rem in hiemem prōdūcere quod, hīs superātīs aut reditū¹²⁸ interclūsīs,¹²⁹ nēminem posteā bellī īnferendī causā in Britanniam trānsitūrum cōnfidēbant. Itaque, rūrsus conjūrātiōne factā, paulātim¹³⁰ ex castrīs discēdere et suōs clam ex agrīs dēdūcere coepērunt.",
          footnoteNos: [124, 125, 126, 127, 128, 129, 130],
          marginalLines: [125, 130],
        },
      ],
      wordsToRemember: [
        {
          latin: "reficiō, reficere, refēcī, refectus",
          english: "repair",
          type: "3, tr.",
        },
        {
          latin: "colloquor, colloquī, colloctūtus sum",
          english: "converse, confer",
          type: "3, intr.",
        },
        {
          latin: "prōdūcō, prōdūcere, prōdūxī, prōductus",
          english: "lead forth, protract",
          type: "3, tr.",
        },
        { latin: "rūrsus", english: "again", type: "adv." },
        { latin: "clam", english: "secretly", type: "adv." },
      ],
      footnotes: [
        {
          no: 121,
          text:
            "possent; subjunctive in a relative characteristic clause; Gr. 633.",
          grammarRefs: ["633"],
        },
        {
          no: 122,
          text:
            "in hiemen: for the winter; in, like ad, is often used with the accusative to express purpose.",
        },
        {
          no: 123,
          text: "prōvideō, prōvidēre, prōvīdī, prōvīsus, 2, tr., care for, provide.",
        },
        { no: 124, text: "paucitās, paucitātis, fewness, small number." },
        { no: 125, text: "exīguitās, exīguitātis, smallness." },
        {
          no: 126,
          text: "rebelliō, rebelliōnis, renewal of war, rebellion, revolt.",
        },
        { no: 127, text: "commeātus, ūs, supplies." },
        { no: 128, text: "reditus, ūs, return." },
        {
          no: 129,
          text: "interclūdō, interclūdere, interclūsī, interclūsus, 3, tr., shut off, cut off.",
        },
        { no: 130, text: "paulātim, adv., gradually." },
      ],
      notes: [
        "Left-edge sliver = f.116 plate (ROMAN CAMP BY NIGHT, rotated).",
        "OCR: \"colloctūtī\" / W-t-R \"colloctūtus sum\" print with extra t (expected \"collocūtī\" / \"collocūtus sum\"); print as seen, verify from photo.",
      ],
    },
    {
      folio: 118,
      image: "IMG_1255",
      heads: ["CAESAR'S MEASURES", "THE BRITONS ATTACK THE SEVENTH LEGION"],
      latin: [
        {
          text:
            "At Caesar, etsī nōndum eōrum cōnsilia cognōverat, tamen ex ēventū¹³¹ nāvium suārum et ex eō quod reliquōs obsidēs nōn dederant, fore¹³² id quod accidit suspicābātur.¹³³ Itaque ad omnēs cāsus¹³⁴ subsidia comparābat. Nam et frūmentum ex agrīs cotidiē¹³⁵ in castra cōnferēbat et, quae gravissimē afflictae¹³⁶ erant nāvēs, eārum māteriā¹³⁷ et aerē¹³⁸ ad reliquās reficiendās¹³⁹ utēbātur, et quae ad eās rēs erant ūsui¹⁴⁰ ex Galliā comparārī jubēbat. Itaque, cum summō studiō ā mīlitibus administrārētur, duodecim¹⁴¹ nāvibus āmīssīs, reliquīs ut nāvigārī commodē¹⁴² posset¹⁴³ effēcit.",
          lineNo: 140,
          footnoteNos: [
            131, 132, 133, 134, 135, 136, 137, 138, 139, 140, 141, 142, 143,
          ],
        },
        {
          text:
            "Dum¹⁴⁴ ea geruntur, legiōne ex cōnsuētūdine¹⁴⁵ ūnā in agrōs missā, quae appellābātur septima,¹⁴⁶ neque ūllā ad id tempus bellī suspiciōne¹⁴⁷ interpositā,¹⁴⁸ cum¹⁴⁹ pars hominum in agrīs maneret, pars etiam in castra ventitāret,¹⁵⁰ eī quī prō portīs",
          lineNo: 145,
          footnoteNos: [144, 145, 146, 147, 148, 149, 150],
          runsOnto: "f.119 (\"castrōrum in statiōne¹⁵¹…\")",
        },
      ],
      footnotes: [
        { no: 131, text: "ēventus, ūs, outcome, issue." },
        {
          no: 132,
          text: "fore = futūrus (a, um) esse; Gr. 360.",
          grammarRefs: ["360"],
        },
        { no: 133, text: "suspicor, 1, tr., suspect, surmise." },
        { no: 134, text: "cāsus, ūs, accident, misfortune." },
        { no: 135, text: "cotidiē, adv., daily." },
        {
          no: 136,
          text: "afflīgō, afflīgere, afflīxī, afflīctus, 3, tr., damage.",
        },
        { no: 137, text: "māteria, ae, material, timber." },
        { no: 138, text: "aes, aeris, n., copper." },
        {
          no: 139,
          text: "reficiō, reficere, refēcī, refectus, 3, tr., repair.",
        },
        { no: 140, text: "ūsui; dative of purpose, Gr. 729.", grammarRefs: ["729"] },
        { no: 141, text: "duodecim, twelve." },
        { no: 142, text: "commodē, readily, easily." },
        { no: 143, text: "nāvigārī posset; impersonal construction." },
        {
          no: 144,
          text:
            "dum, conj., while; present indicative expressing past time, Gr. 569.",
          grammarRefs: ["569"],
        },
        {
          no: 145,
          text: "cōnsuētūdō, cōnsuētūdinis, custom, practice.",
        },
        { no: 146, text: "septimus, a, um, seventh." },
        { no: 147, text: "suspiciō, suspiciōnis, suspicion." },
        { no: 148, text: "interpositā: having arisen." },
        {
          no: 149,
          text: "cum, conj., when, while; Gr. 561.",
          grammarRefs: ["561"],
        },
        { no: 150, text: "ventitō, 1, intr., keep coming, visit." },
      ],
      notes: [
        "No W-t-R on this page.",
      ],
    },
    {
      folio: 119,
      image: "IMG_1256",
      heads: ["SKILL OF THE CHARIOTEERS"],
      latin: [
        {
          text:
            "castrōrum in statiōne¹⁵¹ erant Caesarī nuntiāvērunt pulverem¹⁵² majōrem quam cōnsuētūdō ferret¹⁵³ in eā parte vidērī quam in partem legiō iter fēcisset. Caesar cohortēs quae in stationibus¹⁵¹ erant sēcum in eam partem proficīscī, ex reliquīs duās in statiōnem succēdere,¹⁵⁴ reliquās armārī¹⁵⁵ et celeriter sēsē subsequī jussit. Cum paulō longius ā castrīs prōgressus esset, suōs ab hostibus premī atque aegrē¹⁵⁶ sustinēre et, cōnfertā¹⁵⁷ legiōne, ex omnibus partibus tēla conjicī animadvertit.",
          lineNo: 155,
          footnoteNos: [151, 152, 153, 151, 154, 155, 156, 157],
          marginalLines: [150],
          runsOnto: "carry-over from f.118 — join \"eī quī prō portīs | castrōrum in statiōne¹⁵¹\"",
        },
      ],
      footnotes: [
        {
          no: 151,
          text: "statiō, statiōnis, military post, guard duty.",
        },
        { no: 152, text: "pulvis, pulveris, m., dust." },
        {
          no: 153,
          text:
            "quam cōnsuētūdō ferret: than usual; ferret, fēcissit; subjunctives in subordinate clauses in indirect discourse depending on nuntiāvērunt, Gr. 663-665. Translate as indicative.",
          grammarRefs: ["663-665"],
        },
        {
          no: 154,
          text: "in statiōnem succēdere: to take over the guard duty.",
        },
        { no: 155, text: "armō, 1, tr., arm." },
        { no: 156, text: "aegrē, adv., with difficulty, scarcely." },
        { no: 157, text: "cōnfertus, a, um, crowded together." },
      ],
      notes: [
        "English block quote (All the corn had been cut except in this one spot; the enemy had lain in wait in the woods; the troops' ranks thrown into confusion; the enemy's horse and war-chariots had encompassed them).",
        "Sub-head SKILL OF THE CHARIOTEERS — English block quote (the charioteers drive all over the field, the warriors hurling missiles; they throw the enemy's ranks into confusion by the terror inspired by their horses and the clatter of the wheels; the warriors jump off and fight on foot; the drivers range the cars so that, if the warriors are hard pressed [runs onto f.120]).",
        "No W-t-R on this page.",
      ],
    },
    {
      folio: 120,
      image: "IMG_1257",
      heads: ["CAESAR'S ARRIVAL ENDS THE ATTACK"],
      latin: [
        {
          text:
            "Quibus rēbus perturbātīs nostrīs tempore opportunissimō Caesar auxilium tulit; nam ējus adventū hostēs cōnstitērunt, nostrī sē ex timōre recēpērunt. Quō factō, ad committendum proelium aliēnum¹⁵⁹ esse tempus arbitrātus, suō sē locō¹⁶⁰ cōntinuit, et, brevī tempore intermissō,¹⁶¹ in castra legiōnēs redūxit. Dum haec geruntur, nostrīs omnibus occupātīs,¹⁶² eī¹⁶³ quī erant in agrīs reliquī discessērunt. Secūtae sunt complūrēs diēs¹⁶⁴ tempestātēs, quae et nostrōs in castrīs continērent et hostem ā pugnā prohibērent.¹⁶⁵",
          lineNo: 165,
          footnoteNos: [159, 160, 161, 162, 163, 164, 165],
          marginalLines: [160],
        },
      ],
      wordsToRemember: [
        {
          latin: "discēdō, discēdere, discissī, discessum",
          english: "go away, retire, depart",
          type: "3, intr.",
        },
      ],
      footnotes: [
        {
          no: 158,
          text:
            "Caesar Commentaries on the Gallic War, tr. by T. Rice Holmes, pp. 121-122.",
        },
        { no: 159, text: "aliēnus, a, um, unfavorable." },
        {
          no: 160,
          text: "Recall that in is often omitted with the ablative of locus.",
        },
        {
          no: 161,
          text:
            "intermittō, intermittere, intermīsī, intermissus, 3, tr., send between, make intervene. The ablative absolute, brevī tempore intermissō, cannot well be translated literally; say: after a short interval.",
        },
        { no: 162, text: "occupātus, a, um, occupied." },
        {
          no: 163,
          text: "eī; refers to the Britons. See lines 147-148.",
        },
        {
          no: 164,
          text:
            "complūrēs diēs; accusative of time how long, Gr. 919.",
          grammarRefs: ["919"],
        },
        {
          no: 165,
          text:
            "quae . . . continērent et . . . prohibērent; relative clause of result. Gr. 626.",
          grammarRefs: ["626"],
        },
      ],
      notes: [
        "English carry-over (chariot drill conclusion: …by the enemy's numbers, they may easily get back to them. Thus they exhibit in action the mobility of cavalry combined with the steadiness of infantry; …they will drive their horses at full gallop, keeping them well in hand, down a steep incline, check and turn them in an instant, run along the pole, stand on the yoke, and step backwards again to the cars with the greatest nimbleness.¹⁵⁸).",
      ],
    },
    {
      folio: 121,
      image: "IMG_1258",
      heads: ["THE BRITONS ATTACK THE CAMP", "THE ENEMY SUES FOR PEACE"],
      latin: [
        {
          text:
            "Interim barbarī nuntiōs in omnēs partēs mīsērunt, paucitātemque¹⁶⁶ nostrōrum mīlitum suīs nuntiāvērunt, et quanta,¹⁶⁷ Rōmānīs ē castrīs expulsīs, praedae¹⁶⁸ faciendae atque in perpetuum¹⁶⁹ suī⁷⁰ līberandī facultās¹⁷¹ darētur dēmōnstrāvērunt.",
          lineNo: 170,
          footnoteNos: [166, 167, 168, 169, 170, 171],
        },
        {
          text:
            "Hīs rēbus celeriter magnā multitūdine peditātūs¹⁷² equitātūsque coāctā, ad castra vēnērunt. Caesar, nactus equitēs circiter trīgintā,¹⁷³ quōs Commius, dē quō suprā dictum est, sēcum trānsportāverat, legiōnēs in aciē prō castrīs cōnstituit. Commissō proeliō, diūtius nostrōrum mīlitum impetum hostēs ferre nōn potuērunt et sē in fugam dedērunt. Quōs tantō spatiō¹⁷⁴ secūtī quantum cursū et vīribus efficere potuērunt, complūrēs ex eīs occidērunt; deinde¹⁷⁵ omnibus longē lātēque aedificiīs incēnsīs, sē in castra recēpērunt.",
          footnoteNos: [172, 173, 174, 175],
          marginalLines: [175],
        },
        {
          text: "Eōdem diē lēgātī ab hostibus missī ad Caesarem dē pāce",
          runsOnto: "f.122 (\"vēnērunt. Hīs Caesar…\")",
        },
      ],
      wordsToRemember: [
        { latin: "līberō", english: "free, liberate (cf. līber)", type: "1, tr." },
        { latin: "aedificium, ī", english: "building (cf. aedificō)" },
      ],
      footnotes: [
        { no: 166, text: "paucitās, paucitātīs, fewness, small number." },
        { no: 167, text: "quanta; modifies facultās." },
        { no: 168, text: "praeda, ae, plunder." },
        { no: 169, text: "in perpetuum, forever." },
        {
          no: 170,
          text: "suī; plural in meaning, Gr. 877.",
          grammarRefs: ["877"],
        },
        {
          no: 171,
          text:
            "facultās, facultātīs, power, opportunity, chance, resources, supply.",
        },
        { no: 172, text: "peditātus, ūs, infantry." },
        {
          no: 173,
          text:
            "trīgintā, thirty. His own cavalry had not yet been able to reach Britain.",
        },
        {
          no: 174,
          text: "tantō spatiō . . . quantum: over as great a space . . . as.",
        },
        {
          no: 175,
          text: "deinde, adv., thereupon, then, next.",
        },
      ],
      notes: [
        "OCR: \"suī⁷⁰\" — superscript prints as ⁷⁰ where fn ¹⁷⁰ (suī, Gr. 877) is expected; print as seen, verify from photo.",
      ],
    },
    {
      folio: 122,
      image: "IMG_1259",
      heads: ["CAESAR SAILS FOR THE CONTINENT", "A TREACHEROUS ATTACK"],
      latin: [
        {
          text:
            "vēnērunt. Hīs Caesar numerum obsidum quem ante¹⁷⁶ imperāverat duplicāvit¹⁷⁷ eōsque in Galliam addūcī jussit.",
          lineNo: 180,
          footnoteNos: [176, 177],
          runsOnto: "carry-over from f.121 — join \"dē pāce | vēnērunt\"",
        },
        {
          text:
            "Ipse, idōneam tempestātem nactus, paulō post mediam noctem nāvēs solvit;¹⁷⁸ quae omnēs incolumēs ad continentem¹⁷⁹ pervēnērunt; sed ex eīs onerāriae¹⁸⁰ duae eōsdem portūs quōs reliquae capere nōn potuērunt, et paulō īnfrā¹⁸¹ dēlātae sunt.",
          footnoteNos: [178, 179, 180, 181],
          marginalLines: [185],
        },
        {
          text:
            "Quibus ex nāvibus cum essent expositī¹⁸² mīlitēs circiter trecentī¹⁸³ atque in castra contenderent, Morinī, quōs Caesar in Britanniam proficīscēns pācātōs reliquerat, spē praedae¹⁸⁴ adductī, prīmō¹⁸⁵ nōn ita magnō suōrum numerō circumstetērunt¹⁸⁶ ac nostrōs arma pōnere jussērunt. Cum illī, orbē¹⁸⁷ factō, sēsē dēfenderent, celeriter ad clāmōrem hominum circiter mīlia sex¹⁸⁸ convēnērunt.",
          footnoteNos: [182, 183, 184, 185, 186, 187, 188],
          marginalLines: [190],
        },
      ],
      wordsToRemember: [
        {
          latin: "incolumis, e",
          english: "unhurt, uninjured, safe and sound",
        },
      ],
      footnotes: [
        { no: 176, text: "ante, adv., before." },
        { no: 177, text: "duplicō, 1, tr., double." },
        {
          no: 178,
          text: "solvō, solvere, solvī, solūtus, 3, tr., loosen; w. nāvēs, set sail.",
        },
        { no: 179, text: "continēns, continentis, f., the continent." },
        { no: 180, text: "onerāria, ae (nāvis understood), transport." },
        { no: 181, text: "īnfrā, adv., lower down." },
        {
          no: 182,
          text: "expōnō, expōnere, exposuī, expositus, 3, tr., disembark, set on shore.",
        },
        { no: 183, text: "trecentī, ae, a, three hundred." },
        { no: 184, text: "praeda, ae, plunder." },
        { no: 185, text: "prīmō, adv., at first." },
        {
          no: 186,
          text: "circumsistō, circumsistere, circumstetī, 3, intr., stand around.",
        },
        {
          no: 187,
          text:
            "orbis, orbis, m., ring, circle. Here it refers to a regular military formation used by the Romans when surrounded on all sides.",
        },
        { no: 188, text: "sex, six." },
      ],
      notes: [
        "Right-edge sliver: f.123 illus (soldiers fighting in the orbis ring) — full page read next.",
      ],
    },
    {
      folio: 123,
      image: "IMG_1260",
      heads: ["THE RESCUE", "PUNISHMENT OF THE MORINI AND MENAPII"],
      latin: [
        {
          text:
            "Quā rē nuntiātā, Caesar omnem ex castrīs equitātum suīs auxiliō¹⁸⁹ mīsit. Interim nostrī mīlitēs impetum hostium sustinuērunt, atque amplius hōrīs¹⁹⁰ quattuor fortissimē pugnāvērunt, et, paucīs vulneribus acceptīs, complūrēs ex hīs occidērunt. Posteā vērō quam¹⁹¹ equitātus noster in cōnspectum vēnit, hostēs, abjectīs¹⁹² armīs, fūgērunt, magnusque eōrum numerus est occīsus.",
          footnoteNos: [189, 190, 191, 192],
          marginalLines: [195],
        },
        {
          text:
            "Caesar posterō¹⁹³ diē Titum Labiēnum, lēgātum, cum eīs legiōnibus quās ex Britannia redūxerat in Morinōs, quī rebelliōnem¹⁹⁴",
          lineNo: 200,
          footnoteNos: [193, 194],
          runsOnto: "f.124 (\"fēcerant, mīsit. Quī omnēs…\")",
        },
      ],
      footnotes: [
        {
          no: 189,
          text: "suīs auxiliō; double dative, Gr. 731.",
          grammarRefs: ["731"],
        },
        {
          no: 190,
          text:
            "hōrīs; ablative of comparison after amplius, Gr. 777.",
          grammarRefs: ["777"],
        },
        {
          no: 191,
          text:
            "posteā . . . quam = posteāquam, conj., after, when, as soon as.",
        },
        {
          no: 192,
          text: "abjiciō, abjicere, abjēcī, abjectus, 3, tr., throw away.",
        },
        { no: 193, text: "posterus, a, um, next." },
        {
          no: 194,
          text: "rebelliō, rebelliōnis, renewal of war, rebellion, revolt.",
        },
      ],
      notes: [
        "Illus: \"A ROMAN ORBIS\" (shield-ring formation, javelins flying). Folio interp. between 122/124 (folio corner not in frame).",
        "No W-t-R on this page.",
      ],
    },
    {
      folio: 124,
      image: "IMG_1261",
      heads: ["WINTER QUARTERS"],
      latin: [
        {
          text:
            "fēcerant, mīsit. Quī omnēs ferē in potestātem¹⁹⁵ Labiēnī vēnērunt. At Quīntus Titūrius et Lūcius Cotta, lēgātī, quī in Menapiōrum fīnēs legiōnēs dūxerant, omnibus eōrum agrīs vastātīs et aedificiīs incēnsīs, quod Menapiī sē omnēs in dēnsissimās¹⁹⁶ silvās abdiderant, sē ad Caesarem recēpērunt.",
          lineNo: 205,
          footnoteNos: [195, 196],
          runsOnto: "carry-over from f.123 — join \"quī rebelliōnem¹⁹⁴ | fēcerant, mīsit\"",
        },
        {
          text:
            "Caesar in Belgīs omnium legiōnum hīberna cōnstituit. Eō duae omnīnō cīvitātēs ex Britannia obsidēs mīsērunt; reliquae neglēxērunt.",
        },
      ],
      wordsToRemember: [
        {
          latin: "neglegō, neglegere, neglēxī, neglēctus",
          english: "disregard, neglect",
          type: "3, tr.",
        },
      ],
      footnotes: [
        { no: 195, text: "potestās, potestātīs, power." },
        { no: 196, text: "dēnsus, a, um, thick, dense." },
      ],
      notes: [
        "Right-page sliver previews Story 8 head on f.125: \"8. RE[BELLION IN THE NORTH]\" + \"CAST OF [CHARACTERS]\" (Gajus Arpineius; Quintus Junius; Eburones; Lucius Aurunculejus Cotta \"cocommander… Sabinus\"; Quintus Titurius Sabinus; Carnutes; Tasgetius; Ambiorix; Lucius Petrosidius?; Aduatuci; Nervii; Ceutrones, Grudii, Levaci, Pleumoxii, Geidumni; Quintus Tullius…).",
        "Story 7 END (99–124).",
      ],
    },
  ],
  grammarRefs: STORY_7_GRAMMAR_REFS,
  lineCensus:
    "no marg. line numbers f.99 (English); 5–30 continuous f.101–103; 35–60 continuous f.105–107; none f.109 (continuation); 70–75 f.110; 80–85 f.111; 90–100 f.113–114; 105–120 f.114–115; 125–130 f.117; 140–145 f.118; 150–155 f.119; 160–165 f.120; 170–175 f.121; 180–190 f.122; 195–200 f.123; 205 f.124 — continuous 5–205 across the story. Ftn numbering 1–196 continuous, story-local (photo-read 2026-10-28).",
  specs: [
    {
      id: "sy-s7-vocab",
      kind: "vocab-recall",
      vocabScope: { sectionIds: ["part2-story-7-britain"], lemmas: STORY_7_VOCAB_LEMMAS },
      provenance: { book: "latin2", folio: 101 },
    },
    {
      id: "sy-s7-translate-l2e",
      kind: "translate-l2e",
      vocabScope: { sectionIds: ["part2-story-7-britain"] },
      params: { frameId: "sy-s7-blocks" },
      provenance: { book: "latin2", folio: 101 },
    },
    {
      id: "sy-s7-parse",
      kind: "parse",
      vocabScope: { sectionIds: ["part2-story-7-britain"] },
      provenance: { book: "latin2", folio: 101 },
    },
    {
      id: "sy-s7-gr917",
      kind: "constructions-recall",
      grammarRef: "917",
      vocabScope: { sectionIds: ["part2-story-7-britain"] },
      provenance: { book: "latin2", folio: 103 },
    },
    {
      id: "sy-s7-gr883",
      kind: "constructions-recall",
      grammarRef: "883",
      vocabScope: { sectionIds: ["part2-story-7-britain"] },
      provenance: { book: "latin2", folio: 105 },
    },
    {
      id: "sy-s7-gr920",
      kind: "constructions-recall",
      grammarRef: "920",
      vocabScope: { sectionIds: ["part2-story-7-britain"] },
      provenance: { book: "latin2", folio: 106 },
    },
    {
      id: "sy-s7-gr1023",
      kind: "constructions-recall",
      grammarRef: "1023",
      vocabScope: { sectionIds: ["part2-story-7-britain"] },
      provenance: { book: "latin2", folio: 107 },
    },
    {
      id: "sy-s7-gr596",
      kind: "constructions-recall",
      grammarRef: "596",
      vocabScope: { sectionIds: ["part2-story-7-britain"] },
      provenance: { book: "latin2", folio: 109 },
    },
    {
      id: "sy-s7-gr542",
      kind: "constructions-recall",
      grammarRef: "542",
      vocabScope: { sectionIds: ["part2-story-7-britain"] },
      provenance: { book: "latin2", folio: 111 },
    },
    {
      id: "sy-s7-gr544",
      kind: "constructions-recall",
      grammarRef: "544",
      vocabScope: { sectionIds: ["part2-story-7-britain"] },
      provenance: { book: "latin2", folio: 111 },
    },
    {
      id: "sy-s7-gr663",
      kind: "constructions-recall",
      grammarRef: "663",
      vocabScope: { sectionIds: ["part2-story-7-britain"] },
      provenance: { book: "latin2", folio: 113 },
    },
    {
      id: "sy-s7-gr665",
      kind: "constructions-recall",
      grammarRef: "665",
      vocabScope: { sectionIds: ["part2-story-7-britain"] },
      provenance: { book: "latin2", folio: 113 },
    },
    {
      id: "sy-s7-gr741",
      kind: "constructions-recall",
      grammarRef: "741",
      vocabScope: { sectionIds: ["part2-story-7-britain"] },
      provenance: { book: "latin2", folio: 113 },
    },
    {
      id: "sy-s7-gr331-332",
      kind: "constructions-recall",
      grammarRef: "331-332",
      vocabScope: { sectionIds: ["part2-story-7-britain"] },
      provenance: { book: "latin2", folio: 113 },
    },
    {
      id: "sy-s7-gr573",
      kind: "constructions-recall",
      grammarRef: "573",
      vocabScope: { sectionIds: ["part2-story-7-britain"] },
      provenance: { book: "latin2", folio: 114 },
    },
    {
      id: "sy-s7-gr633",
      kind: "constructions-recall",
      grammarRef: "633",
      vocabScope: { sectionIds: ["part2-story-7-britain"] },
      provenance: { book: "latin2", folio: 117 },
    },
    {
      id: "sy-s7-gr360",
      kind: "constructions-recall",
      grammarRef: "360",
      vocabScope: { sectionIds: ["part2-story-7-britain"] },
      provenance: { book: "latin2", folio: 118 },
    },
    {
      id: "sy-s7-gr729",
      kind: "constructions-recall",
      grammarRef: "729",
      vocabScope: { sectionIds: ["part2-story-7-britain"] },
      provenance: { book: "latin2", folio: 118 },
    },
    {
      id: "sy-s7-gr569",
      kind: "constructions-recall",
      grammarRef: "569",
      vocabScope: { sectionIds: ["part2-story-7-britain"] },
      provenance: { book: "latin2", folio: 118 },
    },
    {
      id: "sy-s7-gr561",
      kind: "constructions-recall",
      grammarRef: "561",
      vocabScope: { sectionIds: ["part2-story-7-britain"] },
      provenance: { book: "latin2", folio: 118 },
    },
    {
      id: "sy-s7-gr663-665",
      kind: "constructions-recall",
      grammarRef: "663-665",
      vocabScope: { sectionIds: ["part2-story-7-britain"] },
      provenance: { book: "latin2", folio: 119 },
    },
    {
      id: "sy-s7-gr919",
      kind: "constructions-recall",
      grammarRef: "919",
      vocabScope: { sectionIds: ["part2-story-7-britain"] },
      provenance: { book: "latin2", folio: 120 },
    },
    {
      id: "sy-s7-gr626",
      kind: "constructions-recall",
      grammarRef: "626",
      vocabScope: { sectionIds: ["part2-story-7-britain"] },
      provenance: { book: "latin2", folio: 120 },
    },
    {
      id: "sy-s7-gr877",
      kind: "constructions-recall",
      grammarRef: "877",
      vocabScope: { sectionIds: ["part2-story-7-britain"] },
      provenance: { book: "latin2", folio: 121 },
    },
    {
      id: "sy-s7-gr731",
      kind: "constructions-recall",
      grammarRef: "731",
      vocabScope: { sectionIds: ["part2-story-7-britain"] },
      provenance: { book: "latin2", folio: 123 },
    },
    {
      id: "sy-s7-gr777",
      kind: "constructions-recall",
      grammarRef: "777",
      vocabScope: { sectionIds: ["part2-story-7-britain"] },
      provenance: { book: "latin2", folio: 123 },
    },
  ],
};

/** The captured Path 1 stories, keyed by the LATIN2_STRUCTURE section id. */
export const LATIN2_SECTION_STORIES: Record<string, Latin2Story> = {
  "part2-story-1-helvetii": STORY_1,
  "part2-story-2-german-peril": STORY_2,
  "part2-story-3-belgians": STORY_3,
  "part2-story-4-alps": STORY_4,
  "part2-story-5-seacoast": STORY_5,
  "part2-story-6-usipetes": STORY_6,
  "part2-story-7-britain": STORY_7,
};
