// storyReader.ts — the Latin 2 story-reader's rendering seam (Path 1).
//
// Pure, no React: turns a captured Latin2Story (data/latin2Stories.ts) into
// the per-folio views the StoryReader screen renders. This is where the
// capture's apparatus semantics are applied — the only place:
//
//   • FOOTNOTE STITCH (runsOnto rule): a footnote the capture marked as
//     running onto the next folio continues on that folio under the SAME
//     printed number; the reader joins anchor + continuation(s) by number
//     (adjacent pages, anchor-declared) and renders the footnote IN FULL on
//     the page where its marker sits. The continuation folio then carries a
//     quiet pointer line — the split footnote is never shown as two halves.
//     A marked footnote whose continuation was never captured (e.g. "tail
//     not re-seen — verify at capture") stays a fragment with its verbatim
//     flag rendered — never silently filled.
//   • CHUNK runsOnto flags RENDER verbatim as join markers under the block;
//     Latin text itself is never merged across folios (pagination stays true
//     to the book).
//   • MARGINAL GUTTER: a chunk's lineNo is the printed right-margin number;
//     marginalLines (numbers whose word anchors the photo-read did not pin)
//     render as a compact gutter list. Display only.
//   • PLATE PAGES: a folio with neither heads nor Latin is a plate/map/
//     illustration page — the reader renders it as a one-line placeholder
//     (plus its apparatus notes), keeping pagination true to the book.
//
// Honesty rules carry through: captured text is verbatim; nothing is
// corrected, elided, or re-chunked here. Where a folio number is cited in a
// pointer line it is the capture's own folio value.
import type {
  Latin2Story,
  Latin2StoryChunk,
  Latin2StoryPage,
} from "~/data/latin2Stories";

/** One Latin chunk as the reader renders it. */
export interface ReaderChunk {
  chunk: Latin2StoryChunk;
  /** Right-margin gutter text: the printed lineNo, or the block's unpinned
   *  marginalLines joined compactly. null when the block carries none. */
  gutter: string | null;
}

/** One footnote as rendered on a page — stitched when the capture marked a
 *  cross-folio continuation. */
export interface ReaderFootnote {
  /** The printed footnote number. */
  no: number;
  /** Verbatim text — anchor plus any captured continuations, joined. */
  text: string;
  /** Grammar § cites (anchor's, then continuations'), deduped, print order. */
  grammarRefs: string[];
  /** The verbatim capture markers (runsOnto) of every joined entry — the
   *  flags render; they are never dropped. */
  runsOnto: string[];
  /** Folio the footnote continues onto, when a continuation was joined. */
  continuesOntoFolio?: number;
}

/** One folio as the reader renders it. */
export interface ReaderPage {
  page: Latin2StoryPage;
  /** Latin-free plate/map/illustration folio (no heads, no Latin). */
  isPlatePage: boolean;
  latin: ReaderChunk[];
  /** Footnotes rendered ON this page (stitched; split footnotes read in full
   *  on the page where their marker sits). */
  footnotes: ReaderFootnote[];
  /** Footnote continuations whose full text was stitched on the previous
   *  page — rendered as quiet pointer lines. */
  continuations: { no: number; fromFolio: number }[];
}

/** The gutter text for one chunk (lineNo first, then unpinned marginalLines). */
function chunkGutter(chunk: Latin2StoryChunk): string | null {
  if (chunk.lineNo != null) return String(chunk.lineNo);
  const lines = chunk.marginalLines ?? [];
  return lines.length > 0 ? lines.join(" · ") : null;
}

/** Build every folio's reader view, in print order. */
export function buildStoryPages(story: Latin2Story): ReaderPage[] {
  const pages = story.pages;
  /** (pageIdx, footnote array idx) of entries consumed as continuations. */
  const consumed = new Set<string>();

  const views: ReaderPage[] = pages.map((page) => ({
    page,
    isPlatePage: !page.heads?.length && !page.latin?.length,
    latin: (page.latin ?? []).map((chunk) => ({
      chunk,
      gutter: chunkGutter(chunk),
    })),
    footnotes: [],
    continuations: [],
  }));

  for (let i = 0; i < pages.length; i++) {
    const page = pages[i];
    const view = views[i];
    const footnotes = page.footnotes ?? [];

    for (let k = 0; k < footnotes.length; k++) {
      const key = `${i}:${k}`;
      if (consumed.has(key)) {
        // A continuation stitched into the previous page's footnote.
        view.continuations.push({
          no: footnotes[k].no,
          fromFolio: pages[i - 1].folio,
        });
        continue;
      }
      // Walk the continuation chain: the anchor declares runsOnto; each next
      // page that repeats the same printed number continues the footnote.
      const anchor = footnotes[k];
      let text = anchor.text;
      const grammarRefs: string[] = [...(anchor.grammarRefs ?? [])];
      const runsOnto: string[] = anchor.runsOnto ? [anchor.runsOnto] : [];
      let continuesOntoFolio: number | undefined;
      let cursorPage = i;
      let current = anchor;
      while (current.runsOnto) {
        const nextPage = pages[cursorPage + 1];
        if (!nextPage) break;
        const nextFns = nextPage.footnotes ?? [];
        const contIdx = nextFns.findIndex(
          (fn, idx) =>
            fn.no === current.no &&
            !consumed.has(`${cursorPage + 1}:${idx}`),
        );
        if (contIdx < 0) break;
        const cont = nextFns[contIdx];
        consumed.add(`${cursorPage + 1}:${contIdx}`);
        text = `${text} ${cont.text}`;
        for (const ref of cont.grammarRefs ?? []) {
          if (!grammarRefs.includes(ref)) grammarRefs.push(ref);
        }
        if (cont.runsOnto) runsOnto.push(cont.runsOnto);
        continuesOntoFolio = nextPage.folio;
        current = cont;
        cursorPage += 1;
      }
      view.footnotes.push({
        no: anchor.no,
        text,
        grammarRefs,
        runsOnto,
        continuesOntoFolio,
      });
    }
  }

  return views;
}
