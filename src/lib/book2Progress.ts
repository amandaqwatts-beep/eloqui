/**
 * book2Progress.ts — Latin 2 (Book 2) per-path progress storage seam.
 *
 * Pure module: no React. Reads/writes ONE localStorage key per student for
 * the Book 2 path choice and a per-path progress record whose shape the
 * capture pipeline fills later. Storage is injectable so tests can run on an
 * in-memory stub (the repo keeps tsc at its baseline without @types/bun, so
 * tests avoid bun:test — see shelfPacking.test.ts for the house pattern).
 *
 * Honesty rule (Minimalist Scholarly, plan rev 72): this module records a
 * path CHOICE and, later, real progress. It never fabricates progress — the
 * shell renders an honest "nothing yet" until capture-pipeline content lands.
 */

import type { Latin2PathId } from "~/data/latin2";
import { LATIN2_EXERCISES_SPINE } from "~/data/latin2";

/** localStorage key — namespaced like the other Eloqui storage keys. */
export const BOOK2_PROGRESS_KEY = "eloqui:latin2:progress";

/** The per-path progress record. Deliberately minimal; grows with content. */
export interface Latin2PathProgress {
  /** The path the student chose ("book" | "caesar"); null = not chosen yet. */
  path: Latin2PathId | null;
  /**
   * Completed section ids (from LATIN2_STRUCTURE), in no guaranteed order —
   * the capture pipeline's content modules own the semantics. Empty until
   * content exists.
   */
  completedSectionIds: string[];
  /**
   * The last section the student opened (resume seam, uniform-menu step 2).
   * A section id from LATIN2_STRUCTURE; null until the first session opens.
   * Recorded on OPEN — running a section is not required to resume it.
   */
  lastSectionId: string | null;
  /** ISO timestamp of the last write; null until the first write. */
  updatedAt: string | null;
}

/** A minimal Storage surface (localStorage satisfies it; tests stub it). */
export interface StorageLike {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
}

const emptyProgress = (): Latin2PathProgress => ({
  path: null,
  completedSectionIds: [],
  lastSectionId: null,
  updatedAt: null,
});

/** The browser localStorage, or null when unavailable (SSR, private mode). */
function defaultStorage(): StorageLike | null {
  try {
    if (typeof localStorage !== "undefined") return localStorage;
  } catch {
    /* storage unavailable */
  }
  return null;
}

/** Load the Book 2 progress record — never throws, never fabricates. */
export function loadBook2Progress(storage?: StorageLike): Latin2PathProgress {
  const store = storage ?? defaultStorage();
  if (!store) return emptyProgress();
  try {
    const raw = store.getItem(BOOK2_PROGRESS_KEY);
    if (!raw) return emptyProgress();
    const parsed: unknown = JSON.parse(raw);
    if (typeof parsed !== "object" || parsed === null) return emptyProgress();
    const rec = parsed as Partial<Latin2PathProgress>;
    return {
      path: rec.path === "book" || rec.path === "caesar" ? rec.path : null,
      completedSectionIds: Array.isArray(rec.completedSectionIds)
        ? rec.completedSectionIds.filter((id): id is string => typeof id === "string")
        : [],
      lastSectionId: typeof rec.lastSectionId === "string" ? rec.lastSectionId : null,
      updatedAt: typeof rec.updatedAt === "string" ? rec.updatedAt : null,
    };
  } catch {
    return emptyProgress();
  }
}

/** Record a completed SECTION (idempotent upsert by section id — the capture
 *  pipeline's content modules own the semantics; StrictMode-safe like the
 *  other record* helpers). No-op without storage; load-modify-save so it never
 *  clobbers a concurrent path choice. */
export function saveBook2SectionCompletion(
  sectionId: string,
  storage?: StorageLike,
): Latin2PathProgress {
  const store = storage ?? defaultStorage();
  const prev = loadBook2Progress(store ?? undefined);
  const completedSectionIds = prev.completedSectionIds.includes(sectionId)
    ? prev.completedSectionIds
    : [...prev.completedSectionIds, sectionId];
  const next: Latin2PathProgress = {
    ...prev,
    completedSectionIds,
    updatedAt: new Date().toISOString(),
  };
  if (store) {
    try {
      store.setItem(BOOK2_PROGRESS_KEY, JSON.stringify(next));
    } catch {
      /* storage unavailable — the completion stays in-session */
    }
  }
  return next;
}

/** Persist the student's path choice (idempotent). No-op without storage. */
export function saveBook2PathChoice(
  path: Latin2PathId,
  storage?: StorageLike,
): Latin2PathProgress {
  const store = storage ?? defaultStorage();
  const next: Latin2PathProgress = {
    ...loadBook2Progress(store ?? undefined),
    path,
    updatedAt: new Date().toISOString(),
  };
  if (store) {
    try {
      store.setItem(BOOK2_PROGRESS_KEY, JSON.stringify(next));
    } catch {
      /* storage unavailable — the choice stays in-session */
    }
  }
  return next;
}

/** Record the last section the student OPENED (resume seam, uniform-menu
 *  step 2). Load-modify-save like the other writers so it never clobbers a
 *  concurrent path choice or completion; StrictMode-safe (idempotent). */
export function saveBook2LastSection(
  sectionId: string,
  storage?: StorageLike,
): Latin2PathProgress {
  const store = storage ?? defaultStorage();
  const next: Latin2PathProgress = {
    ...loadBook2Progress(store ?? undefined),
    lastSectionId: sectionId,
    updatedAt: new Date().toISOString(),
  };
  if (store) {
    try {
      store.setItem(BOOK2_PROGRESS_KEY, JSON.stringify(next));
    } catch {
      /* storage unavailable — the resume pointer stays in-session */
    }
  }
  return next;
}

/**
 * AUDIO_SEAM (placement scope 2026-12-27, step 3): the spine section whose
 * vocabulary universe the Book-2 audio surfaces play — the "current-or-last"
 * spine section. The FURTHEST spine position of:
 *   • the last-opened section (the resume seam) when it IS a spine section —
 *     the placed-into section right after placement, or the one the student
 *     is in now (opening a section never marks it done);
 *   • the furthest completed spine section (placement seeding + real runs).
 * A story last-open does not move the frontier (stories are not spine
 * sections — the Exercises spine runs simultaneous with the reading). A
 * student with neither stands at the book's own beginning (spine[0] = Part IV
 * Review Lesson 1). Pure; returns "" only for an empty spine (never today).
 */
export function latin2AudioFrontierSectionId(
  progress: Latin2PathProgress,
): string {
  const spine = LATIN2_EXERCISES_SPINE.sectionIds;
  if (spine.length === 0) return "";
  const at = (id: string | null | undefined) => (id ? spine.indexOf(id) : -1);
  let best = 0;
  const lastAt = at(progress.lastSectionId);
  if (lastAt > best) best = lastAt;
  for (const id of progress.completedSectionIds) {
    const i = at(id);
    if (i > best) best = i;
  }
  return spine[best];
}

/**
 * Latin 2 placement seeding (placement scope 12-27, step 2). The student is
 * placed INTO a spine section: every spine section BEFORE it is marked
 * completed (the placed-out material counts as done) and the resume seam
 * points at the placed-into section — which is NEVER marked, the student
 * starts there fresh. The spine order is the book's own
 * (LATIN2_EXERCISES_SPINE.sectionIds — Part IV Review Lessons 1–16); an id
 * that is not a spine section is a no-op (never fabricate progress). Pure +
 * injectable like the other writers; idempotent load-modify-save.
 */
export function seedBook2PlacementProgress(
  placedSectionId: string,
  storage?: StorageLike,
): Latin2PathProgress {
  const spine = LATIN2_EXERCISES_SPINE.sectionIds;
  const at = spine.indexOf(placedSectionId);
  if (at < 0) return loadBook2Progress(storage ?? undefined);
  const store = storage ?? defaultStorage();
  const prev = loadBook2Progress(store ?? undefined);
  const completedSectionIds = [...prev.completedSectionIds];
  for (const id of spine.slice(0, at)) {
    if (!completedSectionIds.includes(id)) completedSectionIds.push(id);
  }
  const next: Latin2PathProgress = {
    ...prev,
    completedSectionIds,
    lastSectionId: placedSectionId,
    updatedAt: new Date().toISOString(),
  };
  if (store) {
    try {
      store.setItem(BOOK2_PROGRESS_KEY, JSON.stringify(next));
    } catch {
      /* storage unavailable — the seeding stays in-session */
    }
  }
  return next;
}
