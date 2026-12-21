/**
 * drillSheetLayout.ts — Engine department: the Drill Builder's print layout.
 *
 * A pure ops model of the printed page, in the reference's shape (ops arrays
 * of text/line/rect with x/y/size/color) but with OUR Minimalist Scholarly
 * look: paper white, EB Garamond serif, wood-brown rules, a clean Henle-style
 * workbook page. drillSheetPdf.ts (browser-only) turns these ops into a real
 * PDF over jsPDF + the subset EB Garamond fonts; tests assert on the ops.
 *
 * Two documents from one sheet: the WORKSHEET (writing lines / blank space
 * per item, name/date line, page numbers) and the separate ANSWER KEY (the
 * same prompts with the answer printed — never the student's doc).
 *
 * Pure TypeScript — zero JSX, no jsPDF import, no I/O.
 */

import type { DrillSheet, DrillSection, VocabRoundItem } from "~/engine/drillBuilder";
import { roundAnswer, roundPrompt } from "~/engine/drillBuilder";

// ── Geometry (letter paper, pt) ────────────────────────────────────────────
export const PAGE_W = 612;
export const PAGE_H = 792;
export const MARGIN = { l: 58, r: 58, t: 64, b: 64 };
export const CONTENT_W = PAGE_W - MARGIN.l - MARGIN.r;

// ── Colors (Minimalist Scholarly print palette) ───────────────────────────
export const INK = "#211d19"; // warm near-black
export const MUTED = "#6f665b"; // warm gray
export const ACCENT = "#7a4a24"; // real oak/walnut brown (never yellow-gold)
export const RULE = "#cdc5ba"; // hairline writing rules

export type PdfFont = "R" | "B" | "I";

export type PdfOp =
  | { t: "text"; x: number; y: number; s: string; f: PdfFont; size: number; color: string; ls?: number }
  | { t: "line"; x1: number; y1: number; x2: number; y2: number; w: number; color: string }
  | { t: "rect"; x: number; y: number; w: number; h: number; fill: string };

// ── Text metrics (EBG_WIDTHS from the subset font — same numbers jsPDF uses)
import { EBG_WIDTHS, EBG_WIDTH_UNITS } from "~/pdf/drillFonts";

const WIDTHS = new Map<number, number>(
  EBG_WIDTHS.split(",").map((pair) => {
    const [cp, w] = pair.split(":");
    return [Number(cp), Number(w)];
  }),
);
/** Width table the layout trusts; injectable for tests via setWidthTable. */
let widthTable: Map<number, number> = WIDTHS;
export function setWidthTable(table: Map<number, number>): void {
  widthTable = table;
}

/** Advance width of one character at `size` pt. Unknown chars ≈ 0.5 em. */
export function charWidth(ch: string, size: number): number {
  const cp = ch.codePointAt(0) ?? 0;
  const em = widthTable.get(cp) ?? (cp === 0x20 ? 250 : 500);
  return (em / EBG_WIDTH_UNITS) * size;
}

export function textWidth(s: string, size: number): number {
  let w = 0;
  for (const ch of s) w += charWidth(ch, size);
  return w;
}

/** Greedy wrap to pixel-true lines (never breaks a word). */
export function wrapText(s: string, size: number, maxWidth: number): string[] {
  const words = s.split(/\s+/).filter(Boolean);
  const lines: string[] = [];
  let line = "";
  for (const word of words) {
    const candidate = line ? `${line} ${word}` : word;
    if (line && textWidth(candidate, size) > maxWidth) {
      lines.push(line);
      line = word;
    } else {
      line = candidate;
    }
  }
  if (line) lines.push(line);
  return lines.length ? lines : [""];
}

/** Shrink font size until the string fits one line (floored at 7 pt). */
export function fitSize(s: string, size: number, maxWidth: number): number {
  let fs = size;
  while (fs > 7 && textWidth(s, fs) > maxWidth) fs -= 0.5;
  return fs;
}

// ── Layout constants ──────────────────────────────────────────────────────
const ROW_LH = 12; // wrapped prompt line height
const WRITE_LINE_GAP = 17; // writing-line spacing for E→L answers
const ROW_GAP = 4;
const ROUND_HEAD_H = 15;
const SECTION_HEAD_H = 26;

interface Block {
  h: number;
  gap: number;
  draw: (ops: PdfOp[], x: number, y: number) => void;
}

// ── Header (title, rule, name/date, macron note) ──────────────────────────
function headerBlocks(sheet: DrillSheet, key: boolean): Block[] {
  const blocks: Block[] = [];
  const hasNameDate = !key;
  blocks.push({
    h: hasNameDate ? 82 : 58,
    gap: 8,
    draw: (ops, x, y) => {
      ops.push({ t: "text", x, y: y + 8, s: "ELOQUI DRILL", f: "B", size: 8, color: ACCENT, ls: 1.4 });
      ops.push({
        t: "text",
        x,
        y: y + 30,
        s: sheet.title,
        f: "B",
        size: fitSize(sheet.title, 21, CONTENT_W - 110),
        color: INK,
      });
      if (key) {
        const lab = "ANSWER KEY";
        ops.push({
          t: "text",
          x: x + CONTENT_W - textWidth(lab, 9) - 1.4 * lab.length,
          y: y + 30,
          s: lab,
          f: "B",
          size: 9,
          color: ACCENT,
          ls: 1.4,
        });
      }
      ops.push({ t: "text", x, y: y + 44, s: sheet.poolLabel, f: "I", size: 10, color: MUTED });
      ops.push({ t: "line", x1: x, y1: y + 50, x2: x + CONTENT_W, y2: y + 50, w: 1.3, color: ACCENT });
      if (hasNameDate) {
        ops.push({ t: "text", x, y: y + 66, s: "Name", f: "R", size: 10.5, color: INK });
        ops.push({ t: "line", x1: x + 34, y1: y + 67, x2: x + CONTENT_W * 0.6, y2: y + 67, w: 0.6, color: INK });
        ops.push({ t: "text", x: x + CONTENT_W * 0.64, y: y + 66, s: "Date", f: "R", size: 10.5, color: INK });
        ops.push({
          t: "line",
          x1: x + CONTENT_W * 0.64 + 28,
          y1: y + 67,
          x2: x + CONTENT_W,
          y2: y + 67,
          w: 0.6,
          color: INK,
        });
        ops.push({
          t: "text",
          x,
          y: y + 79,
          s: "Macrons are printed to help you read. You don't need to write them in your answers.",
          f: "I",
          size: 8.5,
          color: MUTED,
        });
      }
    },
  });
  return blocks;
}

// ── Sections + rounds ─────────────────────────────────────────────────────
function sectionHeadBlocks(section: DrillSection): Block[] {
  const blocks: Block[] = [];
  const title = section.title.toUpperCase();
  blocks.push({
    h: 14,
    gap: 2,
    draw: (ops, x, y) => {
      ops.push({ t: "text", x, y: y + 10, s: title, f: "B", size: 9, color: ACCENT, ls: 1.2 });
    },
  });
  const lines = wrapText(section.instructions, 9.5, CONTENT_W);
  blocks.push({
    h: lines.length * 12,
    gap: SECTION_HEAD_H - 14 - lines.length * 12,
    draw: (ops, x, y) => {
      lines.forEach((l, i) =>
        ops.push({ t: "text", x, y: y + 10 + i * 12, s: l, f: "I", size: 9.5, color: MUTED }),
      );
    },
  });
  return blocks;
}

function roundHeadBlocks(direction: string, roundNo: number): Block[] {
  const label =
    direction === "le" ? `Round ${roundNo} · Latin → English` : `Round ${roundNo} · English → Latin`;
  return [
    {
      h: ROUND_HEAD_H,
      gap: 2,
      draw: (ops, x, y) => {
        ops.push({ t: "text", x, y: y + 10, s: label, f: "B", size: 9, color: MUTED, ls: 0.4 });
      },
    },
  ];
}

/** One numbered row: the prompt, then (worksheet) a writing line, or (key)
 *  the answer printed in place. Two lines of room for E→L (full entry). */
function rowBlocks(items: readonly VocabRoundItem[], startIndex: number, key: boolean): Block[] {
  return items.map((item, i) => {
    const n = startIndex + i;
    const prompt = roundPrompt(item);
    const answer = roundAnswer(item);
    const promptFont: PdfFont = item.direction === "le" ? "B" : "R";
    const wrapped = item.direction === "el" ? wrapText(prompt, 10, CONTENT_W - 40) : [prompt];
    const h = 20 + Math.max(1, wrapped.length) * ROW_LH;
    return {
      h,
      gap: ROW_GAP,
      draw: (ops, x, y) => {
        ops.push({ t: "text", x, y: y + 13, s: `${n}.`, f: "R", size: 9, color: MUTED });
        const fs = item.direction === "le" ? fitSize(prompt, 10.5, CONTENT_W - 40) : 10;
        wrapped.forEach((l, k) =>
          ops.push({
            t: "text",
            x: x + 18,
            y: y + 13 + k * ROW_LH,
            s: l,
            f: promptFont,
            size: fs,
            color: INK,
          }),
        );
        if (key) {
          ops.push({
            t: "text",
            x: x + CONTENT_W * 0.44,
            y: y + 13,
            s: answer,
            f: "I",
            size: Math.max(9, fitSize(answer, 10.5, CONTENT_W * 0.56 - 4)),
            color: INK,
          });
        } else {
          // Writing space: one line beside the prompt (same baseline), then
          // one more full line under it for E→L (the full Latin entry).
          const promptEnd =
            x + 18 + (item.direction === "le" ? textWidth(prompt, fs) + 8 : CONTENT_W - 58);
          ops.push({ t: "line", x1: promptEnd, y1: y + 15, x2: x + CONTENT_W, y2: y + 15, w: 0.5, color: RULE });
          ops.push({
            t: "line",
            x1: x + 18,
            y1: y + 15 + WRITE_LINE_GAP,
            x2: x + CONTENT_W,
            y2: y + 15 + WRITE_LINE_GAP,
            w: 0.5,
            color: RULE,
          });
        }
      },
    };
  });
}

function sectionBlocks(section: DrillSection, key: boolean): Block[] {
  const blocks = sectionHeadBlocks(section);
  section.rounds.forEach((round, r) => {
    blocks.push(...roundHeadBlocks(round.direction, r + 1));
    blocks.push(...rowBlocks(round.items, 1, key));
  });
  return blocks;
}

// ── Pagination ────────────────────────────────────────────────────────────
/** A block placed at its absolute page y. */
interface PlacedBlock {
  block: Block;
  y: number;
}

/** Pack blocks into pages with absolute positions; footer/page numbers ride
 *  pageOps. A block never splits across pages (rows are small). */
export function packPages(blocks: readonly Block[]): PlacedBlock[][] {
  const pages: PlacedBlock[][] = [];
  let page: PlacedBlock[] = [];
  let y = MARGIN.t;
  const limit = PAGE_H - MARGIN.b;
  for (const block of blocks) {
    if (page.length && y + block.h > limit) {
      pages.push(page);
      page = [];
      y = MARGIN.t;
    }
    page.push({ block, y });
    y += block.h + block.gap;
  }
  if (page.length) pages.push(page);
  return pages;
}

/** The ops for one page: its blocks plus the running footer. */
export function pageOps(
  page: readonly PlacedBlock[],
  sheet: DrillSheet,
  idx: number,
  pageCount: number,
): PdfOp[] {
  const ops: PdfOp[] = [];
  const x = MARGIN.l;
  for (const { block, y } of page) block.draw(ops, x, y);
  // Footer: sheet title left, page number right (reference parity).
  ops.push({ t: "text", x, y: PAGE_H - MARGIN.b + 18, s: sheet.title, f: "R", size: 8, color: MUTED });
  const pn = `page ${idx + 1} of ${pageCount}`;
  ops.push({
    t: "text",
    x: PAGE_W - MARGIN.r - textWidth(pn, 8),
    y: PAGE_H - MARGIN.b + 18,
    s: pn,
    f: "R",
    size: 8,
    color: MUTED,
  });
  return ops;
}

/**
 * The full document: `key=false` = the worksheet, `key=true` = the separate
 * answer key (same prompts, answers printed, no name/date line, header
 * marked ANSWER KEY).
 */
export function buildDoc(sheet: DrillSheet, key: boolean): PdfOp[][] {
  const blocks = [...headerBlocks(sheet, key)];
  for (const section of sheet.sections) blocks.push(...sectionBlocks(section, key));
  const pages = packPages(blocks);
  return pages.map((page, i) => pageOps(page, sheet, i, pages.length));
}
