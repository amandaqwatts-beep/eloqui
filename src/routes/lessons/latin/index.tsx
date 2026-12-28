/**
 * latin.tsx — thin route orchestrator for Latin 101.
 *
 * All state machines live in the Engine department (src/engine/) and all
 * rendering lives in the Screens department (src/screens/). This file only
 * wires them together: owns the small amount of route-local UI state
 * (drill setup, settings overlay, AI lesson target, diagnostics drill meta)
 * and switches between the screens exposed by the engines.
 *
 * Diagnostics (owner direction 2026-08-11): the route assembles a
 * DiagnosticsSummary from the engine's query functions (loadDiagnostics +
 * getWeakSpots + getConfusionPairs) and passes it to ProgressScreen /
 * ReviewScreen, which stay presentational. Word/pair drills compose decks
 * from the free drill engine and enter the existing drill screen with
 * optional DrillView meta (title/reference/exitLabel).
 */
import { createFileRoute, Link } from "@tanstack/react-router";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";

import latinLessons from "~/data/latinLessons";
import { placementProbes } from "~/data/placementTest";
import { bookLessons } from "~/data/bookLessons";
import { latinSideLessons } from "~/data/latinSideLessons";
import { GRAMMAR_INDEX } from "~/data/grammarIndex";
import { UNIT_REVIEWS, unitToFirstLessonCount, type UnitReview } from "~/data/unitReviews";
import { DIAGNOSTICS_WINDOW_DAYS, MIN_MISTAKE_EVIDENCE, BONUS_DRILL_DEFAULT_COUNT, IMPROVEMENT_ACTIVE_DAYS } from "~/data/settings";
import { LANGUAGES } from "~/data/languages";
import { getDailyWorstLesson } from "~/engine/dailyLesson";
import { getRecommendation } from "~/engine/recommendation";
import { getImprovementStreak, claimBonusDrill, buildBonusDrillDeck, recordStreakDay } from "~/engine/improvementStreak";
import { useLessonEngine } from "~/engine/lesson";
import { usePlacementSearch } from "~/engine/placementSearch";
import { useSettings } from "~/engine/settings";
import { buildLearnedUniverse } from "~/engine/learnedUniverse";
import {
  composeUnitReview,
  createReviewSession,
  isUnitComplete,
  rateReviewItem as rateSessionItem,
  type ReviewItem,
  type ReviewSession,
} from "~/engine/reviewSession";
import {
  buildDrillCards,
  shuffle,
  type DrillCard,
  type DrillKind,
} from "~/lib/drillUtils";
import {
  getWeakSpots,
  getConfusionPairs,
  recordLessonAttempt,
} from "~/engine/diagnostics";
import { loadDiagnostics, recordAttempt, recordUnitReviewCompletion, loadUnitReviews, loadJSON, saveJSON, STORAGE_KEYS } from "~/engine/storage";
import type { BugContext, ConceptKind, ConfusionPair, ExerciseResultDetail } from "~/engine/types";
import { flushBugReports } from "~/lib/bugReport";
import BugReportDialog from "~/components/BugReportDialog";
import {
  buildWordDrillCards,
  buildPairDrillCards,
  pairCheatLine,
  conceptGloss,
  type DiagnosticsSummary,
} from "~/lib/diagnosticUi";

import LessonMenu from "~/screens/LessonMenu";
import LessonIntro from "~/screens/LessonIntro";
import TeachingScreen from "~/screens/TeachingScreen";
import PhaseDrillScreen from "~/screens/PhaseDrillScreen";
import { sumPhaseTallies } from "~/screens/phaseDrillUtil";
import ExerciseScreen from "~/screens/ExerciseScreen";
import LessonCompleteScreen from "~/screens/LessonCompleteScreen";
import DrillSetup from "~/screens/DrillSetup";
import DrillView from "~/screens/DrillView";
import PlacementTest from "~/screens/PlacementTest";
import AIPracticeScreen from "~/screens/AIPracticeScreen";
import SettingsScreen from "~/screens/SettingsScreen";
import AudioPlayerScreen from "~/screens/AudioPlayerScreen";
import RecitationScreen from "~/screens/RecitationScreen";
import SleepAudioScreen from "~/screens/SleepAudioScreen";
import ProgressScreen from "~/screens/ProgressScreen";
import UnitReviewScreen, { type UnitReviewResult } from "~/screens/UnitReviewScreen";
import { loadProgress, getDashboardStats, saveProgress } from "~/engine/progress";
import { speakLatin } from "~/engine/speech";
import { loadAccuracy, recordAccuracy } from "~/engine/storage";
import { useAccountSync } from "~/engine/sync";
import ReviewScreen from "~/screens/ReviewScreen";
import PairDrillScreen from "~/screens/PairDrillScreen";
import { DailyLessonCard, BonusLessonCard } from "~/components/ProficiencyCards";
import WindowFrame from "~/components/WindowFrame";
import FoundationsEntry from "~/components/FoundationsEntry";

export const Route = createFileRoute("/lessons/latin/")({
  component: LatinLessons,
});

/**
 * ReviewItemMeta carries no kind field (engine touchpoint §3 gotcha) — inline
 * prefix switch fills ConceptKind for recordAttempt: "vocab:<lemma>" → vocab,
 * "concept:<lessonId>" → concept, "lesson:<id>" → lesson (fallback).
 */
function reviewConceptKind(conceptId: string): ConceptKind {
  if (conceptId.startsWith("vocab:")) return "vocab";
  if (conceptId.startsWith("concept:")) return "concept";
  return "lesson";
}

function LatinLessons() {
  // ── Engine hooks (state machines) ────────────────────────────
  const language = LANGUAGES.latin;
  // Account sync (Phase 1): boots the background sync engine once (client
  // only, offline-first, never a gate — SSR stays anonymous).
  useAccountSync();
  // Bug reports (beta bug-report flow): retry anything queued while offline
  // — exactly-once on the server (ON CONFLICT DO NOTHING), no-op when empty.
  useEffect(() => {
    flushBugReports();
  }, []);
  // Placement runs at UNIT granularity (14 units × 2 questions each; the
  // result grid shows one row per unit). The engine's raw startLevel is a
  // UNIT number 1–14; the mapper converts it to a LESSON COUNT (this unit's
  // first lesson) before persistence so createInitialState (engine/lesson.ts)
  // can clamp the stored value as a lesson count in 1..134.
  const lesson = useLessonEngine(latinLessons, language.id);
  // QA-8 fix: route-owned confirmation for an applied placement result —
  // rendered on the menu until dismissed (visible "where the student starts").
  const [placementNotice, setPlacementNotice] = useState<string | null>(null);
  const placement = usePlacementSearch(
    placementProbes,
    language.id,
    // Latin: unit → lesson count for storage (same mapStartLevel seam as before).
    (unit) => unitToFirstLessonCount[unit] ?? unit,
    // Urgent fix (2026-08-19): seeding the placed-out lessons into
    // verbum-progress-latin at the persistence seam — the learned universe /
    // unit-review / "met words" pools derive from loadProgress, which
    // placement otherwise never touches (owner: "placement test does not
    // update the vocab list").
    latinLessons,
    // QA-8 fix: applying the result (Keep the result / Start from Unit N /
    // Start from the beginning) now DISMISSES — refresh the unlock frontier
    // in place, return to the menu, and confirm where the student now starts.
    (unit) => {
      const mapped = unitToFirstLessonCount[unit] ?? unit;
      lesson.applyPlacementResult(mapped);
      lesson.backToMenu();
      setPlacementNotice(
        `Placement applied — your course now starts at Unit ${unit}.`,
      );
    },
  );
  const settingsEngine = useSettings(language.id);
  const pronMode = settingsEngine.settings.pronMode;

  // ── Route-local UI state ─────────────────────────────────────
  const [drillMode, setDrillMode] = useState<DrillKind | "mixed">("mixed");
  const [drillCount, setDrillCount] = useState<10 | 20 | "all">(10);
  const [drillCards, setDrillCards] = useState<DrillCard[] | null>(null);
  const [aiLessonId, setAiLessonId] = useState<number | null>(null);
  const [showSettings, setShowSettings] = useState(false);
  // Bug-report dialog (beta, PR #78 pattern): the route owns the ONE dialog.
  // Screens get an onReportBug callback; the captured context reflects the
  // screen the student filed from (BugContext fields auto-attach in the dialog).
  const [bugContext, setBugContext] = useState<BugContext | null>(null);
  const showBugReportOpen = bugContext !== null;
  /** PR #78 pattern: capture-and-open — each caller passes the context it knows. */
  const openBugReport = useCallback((ctx: BugContext) => setBugContext(ctx), []);
  const [showAudio, setShowAudio] = useState(false);
  const [showRecite, setShowRecite] = useState(false);
  const [showSleepAudio, setShowSleepAudio] = useState(false);
  const [showProgress, setShowProgress] = useState(false);
  const [showReview, setShowReview] = useState(false);
  // Origin-aware drill exits (§1.3): diagnostics drills launched from the
  // Progress / Review overlays return to that overlay instead of the menu.
  const [drillOrigin, setDrillOrigin] = useState<"menu" | "progress" | "review">("menu");
  // Diagnostics drill session meta (UI-spec §6): title/reference/exitLabel
  // passed through to DrillView; pendingPair gates the pair-drill intro.
  // P2 adds instructionOverride (bonus deck tiers 3–4) and badgeLine (bonus
  // drill chip) — both optional, absent → DrillView output byte-identical.
  const [drillMeta, setDrillMeta] = useState<{
    title?: string;
    reference?: string;
    exitLabel?: string;
    instructionOverride?: Partial<Record<DrillKind, string>>;
    badgeLine?: string;
  } | null>(null);
  const [pendingPair, setPendingPair] = useState<ConfusionPair | null>(null);
  // P2 — unit-review session (review-system rework). Route-owned composition +
  // session (engine machine); UnitReviewScreen renders. Overlay placement
  // (design §3 P2 — lead decision): zero engine change, menu stays mounted.
  const [unitReview, setUnitReview] = useState<{
    unit: UnitReview;
    items: ReviewItem[];
    session: ReviewSession;
  } | null>(null);

  // ── Diagnostics summary (assembled per render — the event log is small) ──
  const diagnosticsEvents = loadDiagnostics(language.id);
  const summary: DiagnosticsSummary = {
    windowDays: DIAGNOSTICS_WINDOW_DAYS,
    answerCount: diagnosticsEvents.length,
    enoughData: diagnosticsEvents.length >= MIN_MISTAKE_EVIDENCE,
    weakSpots: getWeakSpots(diagnosticsEvents, latinLessons),
    confusionPairs: getConfusionPairs(diagnosticsEvents, latinLessons),
  };

  // ── Proficiency cards (P2): daily worst-area lesson + improvement streak ──
  // Both are pure reads (getDailyWorstLesson / getImprovementStreak write
  // nothing); derived per render alongside the summary. Same (events,
  // progress, language, UTC date) → byte-identical card.
  const progressAll = loadProgress(language.id);
  const completedLessonIds = progressAll.filter((p) => p.completed).map((p) => p.lessonId);
  // AUDIO_SEAM (placement scope 2026-12-27, step 3 — Book-1 nit): the Listen
  // pool opens on the student's frontier lesson — the first UNLOCKED lesson
  // not yet completed (the placed-into lesson right after placement, moving
  // forward as they complete; the last unlocked one when all unlocked are
  // complete) — instead of always lesson 1.
  const audioCompletedSet = new Set(completedLessonIds);
  let audioDefaultLessonId = latinLessons[lesson.unlockedLessons - 1]?.id ?? 1;
  for (let i = 0; i < lesson.unlockedLessons; i++) {
    const l = latinLessons[i];
    if (l && !audioCompletedSet.has(l.id)) {
      audioDefaultLessonId = l.id;
      break;
    }
  }
  // P2 — unit-review spines unlock ONLY via isUnitComplete(loadProgress)
  // (design edges #4/#12): placement-seeded frontiers and dev-mode unlock must
  // never open a review for an uncompleted unit.
  const unitReviewUnlocked = new Set(
    UNIT_REVIEWS.filter((u) => isUnitComplete(u, progressAll)).map((u) => u.unitNumber),
  );
  // FIX-D (QA-R3): the recommendation card must agree with the stored
  // placement result — ONE source of truth. A student placed into unit N
  // tested out of the units before it: the placement seeding marks those
  // spines complete, which made the card recommend "Unit 1 Review" against
  // the placement banner ("course now starts at Unit 14"). The review rung of
  // the ladder therefore only considers units at/after the stored start unit.
  // The stored startLevel is the mapped LESSON COUNT (unitToFirstLessonCount);
  // invert it to the start unit (0 = no stored result → nothing filtered).
  // The review spines themselves stay openable — this scopes the RECOMMENDATION
  // only, never the shelf's review unlock gate (design edges #4/#12).
  const storedPlacement = loadJSON<{ startLevel?: number } | null>(
    STORAGE_KEYS.PLACEMENT_RESULT,
    null,
    language.id,
  );
  const placementStartLevel = storedPlacement?.startLevel ?? 0;
  const placedStartUnit = Object.entries(unitToFirstLessonCount)
    .map(([u, first]) => [Number(u), first] as const)
    .filter(([, first]) => first <= placementStartLevel)
    .reduce((acc, [u]) => Math.max(acc, u), 0);
  const recommendableReviewUnits = [...unitReviewUnlocked]
    .filter((u) => u >= placedStartUnit)
    .sort((a, b) => a - b);
  const dailyLesson = getDailyWorstLesson({
    events: diagnosticsEvents,
    lessons: latinLessons,
    completedLessonIds,
    unlockedLessons: lesson.unlockedLessons,
    language: language.id,
  });
  const streak = getImprovementStreak(diagnosticsEvents, { language: language.id });
  const dailyCompleted = dailyLesson ? completedLessonIds.includes(dailyLesson.lessonId) : false;
  const bonusClaimable = streak.streakDays >= IMPROVEMENT_ACTIVE_DAYS && !streak.bonusClaimedToday;

  // ── Free-zone "do the recommended" (owner directive 2026-09-10) ──
  // One composer call per render, next to the other derivations — pure, no
  // storage writes (mirrors dailyLesson). Inputs reuse what the route already
  // loaded: progress, diagnostics, unit-review unlock set, streak state.
  const unitReviewsCompleted = Object.keys(loadUnitReviews(language.id).completed).map(Number);
  const recommendation = getRecommendation({
    lessons: latinLessons,
    unlockedLessons: lesson.unlockedLessons,
    completedLessonIds,
    // FIX-D: placement-filtered — see the placedStartUnit derivation above.
    unitReviewUnlocked: recommendableReviewUnits,
    unitReviewsCompleted,
    bonusClaimable,
    streakDays: streak.streakDays,
    dailyLesson,
    language: language.id,
  });

  // ── Four-phase lesson loop (STEP 3: taught→memorized) ─────────────
  // Every Latin lesson start goes through PHASE_START so a partially-done
  // four-phase run (persisted per lesson id) resumes where it left off,
  // instead of the legacy single-pass start. Unlock guard preserved (the
  // reducer's PHASE_START case itself has no guard).
  const selectPhaseLesson = useCallback(
    (idx: number) => {
      const l = latinLessons[idx];
      if (l && idx < lesson.unlockedLessons) lesson.startPhaseLesson(idx, l.id);
    },
    [lesson],
  );

  // ── QA-3 fix: deep-link (?lesson=N) + per-language resume ─────────────
  // (a) Deep-link: a /lessons/latin?lesson=N load opens that lesson directly
  // (mount-only; invalid/locked ids fall through to the menu). The URL is
  // synced with replaceState while a lesson is open and cleared on menu
  // return, so a mid-lesson hard reload lands back IN the lesson.
  // (b) Resume: the last open lesson id persists per language
  // (verbum-last-lesson-<lang>); the menu shows a quiet "Resume: Lesson N"
  // button when no param is in play. PHASE-LEVEL resume (restoring the
  // in-phase question position) is out of scope — the per-lesson four-phase
  // run already resumes at its first not-yet-passed phase.
  const LESSON_VIEW_SCREENS = useMemo(
    () =>
      new Set<string>([
        "teaching",
        "intro",
        "exercise",
        "complete",
        "memorized",
        "quizzed",
        "incorporated",
      ]),
    [],
  );
  const deepLinkAppliedRef = useRef(false);
  const syncedUrlLessonRef = useRef<number | null>(null);
  useEffect(() => {
    if (deepLinkAppliedRef.current) return;
    deepLinkAppliedRef.current = true;
    try {
      const raw = new URLSearchParams(window.location.search).get("lesson");
      if (!raw) return;
      const id = Number(raw);
      const idx = latinLessons.findIndex((l) => l.id === id);
      if (idx >= 0 && idx < lesson.unlockedLessons) {
        lesson.startPhaseLesson(idx, latinLessons[idx].id);
      } else {
        // Unopenable param (unknown/locked id) — strip it so the menu renders
        // clean and the resume affordance stays available.
        window.history.replaceState(null, "", window.location.pathname);
      }
    } catch {
      // No window / no storage — menu as usual.
    }
    // Mount-only: the fresh-load URL decides. Lesson state below is the
    // hydrated-at-mount snapshot, which is exactly what the param opens into.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  useEffect(() => {
    try {
      if (LESSON_VIEW_SCREENS.has(lesson.screen)) {
        const id = lesson.currentLesson.id;
        if (syncedUrlLessonRef.current !== id) {
          syncedUrlLessonRef.current = id;
          saveJSON(STORAGE_KEYS.LAST_LESSON, id, language.id);
          window.history.replaceState(
            null,
            "",
            `${window.location.pathname}?lesson=${id}`,
          );
        }
        return;
      }
      if (lesson.screen === "menu" && syncedUrlLessonRef.current !== null) {
        syncedUrlLessonRef.current = null;
        if (window.location.search) {
          window.history.replaceState(null, "", window.location.pathname);
        }
      }
    } catch {
      // replaceState unavailable (SSR/privacy mode) — in-app state still works.
    }
  }, [lesson.screen, lesson.currentLesson.id, language.id, LESSON_VIEW_SCREENS]);

  // Resume derivation: last open lesson, only while still unlocked. Recomputed
  // per menu render (storage reads in the render body are this route's pattern).
  const lastLessonId = loadJSON<number | null>(STORAGE_KEYS.LAST_LESSON, null, language.id);
  const lastLessonIdx = lastLessonId
    ? latinLessons.findIndex((l) => l.id === lastLessonId)
    : -1;
  const resumeLesson =
    lastLessonIdx >= 0 && lastLessonIdx < lesson.unlockedLessons
      ? {
          lessonNumber: lastLessonIdx + 1,
          title: latinLessons[lastLessonIdx]?.title,
          idx: lastLessonIdx,
        }
      : null;
  const onResumeLesson = useCallback(() => {
    if (!resumeLesson) return;
    setPlacementNotice(null);
    selectPhaseLesson(resumeLesson.idx);
  }, [resumeLesson, selectPhaseLesson]);

  // Navigation wrappers: keep engine screen transitions in sync with
  // route-local state the screens don't own.
  const openDrill = useCallback(() => {
    setDrillCards(null); // re-enter drill from the setup screen
    setDrillOrigin("menu"); // plain menu drill exits to the menu
    lesson.goToDrill();
  }, [lesson]);

  const openAIPractice = useCallback(
    (lessonId: number) => {
      setAiLessonId(lessonId);
      lesson.goToAIPractice(lessonId);
    },
    [lesson],
  );

  const startDrill = useCallback(() => {
    const pool = shuffle(
      buildDrillCards(
        latinLessons,
        lesson.unlockedLessons,
        drillMode,
        pronMode,
      ),
    );
    setDrillCards(
      pool.slice(0, drillCount === "all" ? pool.length : drillCount),
    );
  }, [lesson.unlockedLessons, drillMode, drillCount, pronMode]);

  const restartMissed = useCallback(
    (cards: DrillCard[]) => setDrillCards(cards),
    [],
  );

  // ── Diagnostics drill wiring (UI-spec §6) ────────────────────
  // Exit label + return target derive from the origin overlay (drillOrigin),
  // captured when the drill starts — the overlays unmount during the drill
  // run, so the live showProgress/showReview booleans are unreliable mid-run.

  const startWordDrill = useCallback(
    (conceptId: string) => {
      const spot = summary.weakSpots.find((s) => s.conceptId === conceptId);
      const partnerConceptId =
        spot?.mainMistake?.type === "confused-with"
          ? spot.mainMistake.partner?.conceptId
          : undefined;
      const cards = buildWordDrillCards({
        conceptId,
        partnerConceptId,
        lessons: latinLessons,
        pronMode,
      });
      const origin = showProgress ? "progress" : "review";
      setDrillOrigin(origin);
      setPendingPair(null);
      setDrillMeta({
        title: "🎯 Word Drill",
        reference: partnerConceptId
          ? pairCheatLine(
              {
                a: conceptId,
                b: partnerConceptId,
                labelA: spot?.label ?? conceptId,
                labelB: spot?.mainMistake?.partner?.label ?? partnerConceptId,
                aToB: 0,
                bToA: 0,
                total: 0,
                attempts: 0,
                rate: 0,
              },
              latinLessons,
            )
          : undefined,
        exitLabel: origin === "progress" ? "Back to Progress" : "Back to Review",
      });
      if (cards.length === 0) {
        lesson.backToMenu();
        return;
      }
      setDrillCards(cards);
      lesson.goToDrill();
    },
    [summary.weakSpots, pronMode, lesson, showProgress],
  );

  const beginPairDrill = useCallback(
    (pair: ConfusionPair) => {
      setDrillOrigin(showProgress ? "progress" : "review");
      setDrillCards(null);
      setPendingPair(pair);
      lesson.goToDrill();
    },
    [lesson, showProgress],
  );

  const startPairDrill = useCallback(
    (pair: ConfusionPair) => {
      const cards = buildPairDrillCards({
        pair,
        lessons: latinLessons,
        pronMode,
      });
      if (cards.length === 0) {
        setPendingPair(null);
        lesson.backToMenu();
        return;
      }
      const exitLabel =
        drillOrigin === "progress"
          ? "Back to Progress"
          : drillOrigin === "review"
            ? "Back to Review"
            : "Back to Lessons";
      setPendingPair(null);
      setDrillCards(cards);
      setDrillMeta({
        title: "⚔️ Confusion Drill",
        reference: pairCheatLine(pair, latinLessons),
        exitLabel,
      });
      lesson.goToDrill();
    },
    [pronMode, lesson, drillOrigin],
  );

  const exitDiagnosticsDrill = useCallback(() => {
    setDrillMeta(null);
    setDrillCards(null);
    setPendingPair(null);
    // §1.3 origin-aware exits: drills launched from the Progress / Review
    // overlays return to that overlay; plain menu drills return to the menu.
    if (drillOrigin === "progress") setShowProgress(true);
    else if (drillOrigin === "review") setShowReview(true);
    lesson.backToMenu();
  }, [lesson, drillOrigin]);

  const openLessonFromDiagnostics = useCallback(
    (lessonId: number) => {
      const idx = latinLessons.findIndex((l) => l.id === lessonId);
      if (idx >= 0 && idx < lesson.unlockedLessons) {
        setShowProgress(false);
        setShowReview(false);
        lesson.startPhaseLesson(idx, latinLessons[idx].id);
      }
    },
    [lesson],
  );

  // ── P2 unit reviews (review-system rework) ─────────────────────
  // Composition pipeline (design §2.4): guard isUnitComplete → build the
  // learned universe (completed lessons + the unit's max-array-index lesson as
  // the in-flight lesson — its words are met even though saveProgress hasn't
  // fired, same rule as sleep audio / learnedUniverse §1.1) → composeUnitReview
  // → createReviewSession. The engine does all of it; the route just wires.
  const openUnitReview = useCallback(
    (unitNumber: number) => {
      const unit = UNIT_REVIEWS[unitNumber - 1];
      if (!unit) return;
      const progress = loadProgress(language.id);
      // Gate: loadProgress only — NEVER unlockedLessons (edges #4/#12).
      if (!isUnitComplete(unit, progress)) return;
      const completed = progress.filter((p) => p.completed).map((p) => p.lessonId);
      const unitLesson = unit.lessonIds
        .map((id) => ({ id, idx: latinLessons.findIndex((l) => l.id === id) }))
        .filter((e) => e.idx >= 0)
        .sort((a, b) => b.idx - a.idx)[0];
      const universe = buildLearnedUniverse({
        lessons: latinLessons,
        completedLessonIds: completed,
        currentLessonId: unitLesson?.id,
      });
      const items = composeUnitReview({
        unit,
        lessons: latinLessons,
        universe,
        progress,
        pronMode,
        language: language.id,
      });
      if (items.length === 0) return; // never fabricate — incomplete unit or empty
      setUnitReview({ unit, items, session: createReviewSession(unit.unitNumber, items) });
    },
    [pronMode],
  );

  // Advance the engine session machine (rateReviewItem — pure; the screen
  // never holds session state itself).
  const rateUnitReviewItem = useCallback((correct: boolean) => {
    setUnitReview((prev) => {
      if (!prev || prev.session.done) return prev;
      return {
        ...prev,
        session: rateSessionItem(
          prev.session,
          correct,
          prev.items.length,
          prev.items[prev.session.index],
        ),
      };
    });
  }, []);

  // Completion handler (design §2.4): recordUnitReviewCompletion (idempotent
  // upsert by unitNumber — StrictMode-safe) + per-item recordAttempt with
  // source:"review" so reviews feed weak spots / confusion pairs / daily
  // worst-area / improvement streak. Never touches verbum-progress (edge #10).
  const completeUnitReview = useCallback(
    (results: UnitReviewResult[]) => {
      if (!unitReview) return;
      const { unit, items } = unitReview;
      const score = items.length > 0 ? results.filter((r) => r.ok).length / items.length : 0;
      recordUnitReviewCompletion(unit.unitNumber, score, language.id);
      for (const r of results) {
        recordAttempt(
          {
            conceptId: r.item.conceptId,
            tags: r.item.tags,
            kind: reviewConceptKind(r.item.conceptId),
            ok: r.ok,
            source: "review",
            context: r.item.id,
            mistake: r.ok ? undefined : "unknown",
            wrong: r.wrong,
            expected: r.item.expected,
          },
          language.id,
        );
      }
    },
    [unitReview],
  );

  // ── Proficiency cards (P2) handlers ───────────────────────────
  // Daily lesson card: SELECT_LESSON resets the run and opens at teaching.
  const openDailyLesson = useCallback(() => {
    if (!dailyLesson) return;
    const idx = latinLessons.findIndex((l) => l.id === dailyLesson.lessonId);
    if (idx >= 0 && idx < lesson.unlockedLessons && latinLessons[idx]) {
      lesson.startPhaseLesson(idx, latinLessons[idx].id);
    }
  }, [dailyLesson, lesson]);

  // Bonus drill card: claim first (gates + records the daily entitlement),
  // then build the tiered deck. Empty deck (no worst area resolves) falls
  // back to a generic mixed review deck (lead decision B).
  const startBonusDrill = useCallback(() => {
    const claimed = claimBonusDrill(language.id);
    if (!claimed) return;
    setDrillOrigin("menu"); // bonus drills always exit to the menu
    const deck = buildBonusDrillDeck({
      tier: streak.tier,
      events: diagnosticsEvents,
      lessons: latinLessons,
      pronMode,
    });
    if (deck.cards.length === 0) {
      const pool = shuffle(
        buildDrillCards(latinLessons, lesson.unlockedLessons, "mixed", pronMode),
      );
      setDrillCards(pool.slice(0, BONUS_DRILL_DEFAULT_COUNT));
    } else {
      setDrillCards(deck.cards);
    }
    setDrillMeta({
      title: "⭐ Bonus Lesson",
      reference: deck.reference,
      exitLabel: "Back to Lessons",
      instructionOverride: deck.instructionOverride,
      badgeLine: "⭐ Bonus lesson unlocked",
    });
    lesson.goToDrill();
  }, [streak.tier, diagnosticsEvents, pronMode, lesson]);

  // ── Free-zone "do the recommended" dispatch ───────────────────
  // default zone (LessonMenu + DrillSetup): lesson → four-phase start
  // (idx<unlockedLessons findIndex guard), unit-review → menu + overlay,
  // drill → bonus claim. AI zone: a lesson rec jumps AI practice to that
  // lesson instead (idle-only — AIPracticeScreen remounts on key={lesson.id}).
  const doRecommended = useCallback(
    (zone: "default" | "ai" = "default") => {
      if (!recommendation) return;
      if (recommendation.kind === "drill") {
        startBonusDrill();
        return;
      }
      if (recommendation.kind === "unit-review") {
        lesson.backToMenu(); // the route renders the review overlay over the menu
        openUnitReview(recommendation.id);
        return;
      }
      if (zone === "ai") {
        openAIPractice(recommendation.id);
        return;
      }
      const idx = latinLessons.findIndex((l) => l.id === recommendation.id);
      if (idx >= 0 && idx < lesson.unlockedLessons && latinLessons[idx]) {
        lesson.startPhaseLesson(idx, latinLessons[idx].id);
      }
    },
    [recommendation, startBonusDrill, lesson, openUnitReview, openAIPractice],
  );

  const aiLesson =
    latinLessons.find((l) => l.id === aiLessonId) ?? lesson.currentLesson;

  // ── F13: gate the shelf's scroll-to-frontier (§1.3) ──────────
  // The menu mounts fresh on page load (auto-open to the frontier — the
  // ratified v2 behavior) but also remounts when a mode (drill / placement /
  // AI) exits. The shelf scroll on a mode return is the "yank" — so once the
  // menu has mounted this page load, the scroll fires only when the frontier
  // moved past the last viewed one (persisted in sessionStorage, keyed by
  // language, written by Bookshelf). The frontier book still expands.
  const menuMountedRef = useRef(false);
  useEffect(() => {
    if (lesson.screen === "menu") menuMountedRef.current = true;
  }, [lesson.screen]);
  const frontierKey = `eloqui:frontier:${language.id}`;
  let suppressFrontierScroll = false;
  if (menuMountedRef.current) {
    try {
      suppressFrontierScroll =
        Number(sessionStorage.getItem(frontierKey)) === lesson.unlockedLessons;
    } catch {
      suppressFrontierScroll = false; // storage unavailable — scroll as before
    }
  }

  const screenView = (() => {
    switch (lesson.screen) {
    case "menu":
      // Overlay stack (design §1.1/§1.2): the shelf NEVER unmounts while a
      // window is open. LessonMenu renders always; utility windows mount as
      // WindowFrame overlays (z-60) on top, so scroll position, expanded
      // book, and open culture section survive every round trip.
      return (
        <>
          <LessonMenu
            lessons={latinLessons}
            unlockedLessons={lesson.unlockedLessons}
            onSelectLesson={selectPhaseLesson}
            onOpenDrill={openDrill}
            onOpenPlacement={lesson.goToPlacement}
            onOpenAIPractice={openAIPractice}
            onOpenSettings={() => setShowSettings(true)}
            onReportBug={() => openBugReport({ screen: "menu" })}
            onOpenAudio={() => setShowAudio(true)}
            onOpenRecite={() => setShowRecite(true)}
            onOpenSleep={() => setShowSleepAudio(true)}
            onOpenProgress={() => setShowProgress(true)}
            onOpenReview={() => setShowReview(true)}
            devMode={settingsEngine.settings.devMode}
            lessonProgress={loadProgress(language.id)}
            bookLessons={bookLessons}
            sideLessons={latinSideLessons}
            grammarTopics={GRAMMAR_INDEX}
            languageId={language.id}
            suppressFrontierScroll={suppressFrontierScroll}
            onOpenUnitReview={openUnitReview}
            unitReviewUnlocked={unitReviewUnlocked}
            recommendation={recommendation}
            onDoRecommended={() => doRecommended()}
            resumeLesson={resumeLesson}
            onResumeLesson={onResumeLesson}
            // FIX-A (QA-R4): the shelf's sibling books were reachable only via
            // the landing hub (Languages → Latin); the bookshelf menu itself
            // had no entry. A quiet route-owned link exposes Book 2 / Book 3.
            shelfEntry={
              <div className="mb-4 text-center">
                <Link
                  to="/shelf/$language"
                  params={{ language: "latin" }}
                  className="text-sm font-semibold text-burgundy-700 transition hover:text-burgundy-600"
                >
                  📚 The Latin shelf — Book II: Henle Second Year Latin (Latin 2) →
                </Link>
              </div>
            }
            noticeBanner={
              placementNotice ? (
                <div className="mb-4 flex items-center justify-between gap-3 rounded-xl border border-green-300 bg-green-50 px-4 py-3 text-sm font-semibold text-green-800">
                  <span>✅ {placementNotice}</span>
                  <button
                    type="button"
                    onClick={() => setPlacementNotice(null)}
                    aria-label="Dismiss"
                    className="text-lg leading-none text-green-700 hover:text-green-900"
                  >
                    ×
                  </button>
                </div>
              ) : null
            }
            foundationsEntry={<FoundationsEntry />}
            menuCards={
              <>
                <DailyLessonCard
                  dailyLesson={dailyLesson}
                  completed={dailyCompleted}
                  onOpen={openDailyLesson}
                />
                <BonusLessonCard
                  streak={streak}
                  claimable={bonusClaimable}
                  onClaim={startBonusDrill}
                />
              </>
            }
            onCultureResult={(exercise, hostLessonId, detail) =>
              recordAttempt(
                {
                  conceptId: `culture:${exercise.id}`,
                  tags: [`lesson:${hostLessonId}`],
                  kind: "concept",
                  ok: detail.correct,
                  source: "review",
                  context: exercise.id,
                  mistake: detail.correct ? undefined : "unknown",
                  wrong: detail.wrong,
                  expected: detail.expected,
                },
                language.id,
              )
            }
          />
          {showSettings && (
            <SettingsScreen
              settings={settingsEngine.settings}
              onUpdateSettings={settingsEngine.updateSettings}
              onClearData={settingsEngine.clearAllData}
              onEnableDevMode={settingsEngine.enableDevMode}
              onBack={() => setShowSettings(false)}
              onReportBug={() => openBugReport({ screen: "settings" })}
            />
          )}
          {showProgress && (
            <ProgressScreen
              lessons={latinLessons}
              stats={getDashboardStats(latinLessons.length, [], language.id, diagnosticsEvents, streak.streakDays)}
              lessonProgress={loadProgress(language.id)}
              onBack={() => setShowProgress(false)}
              onOpenReview={() => { setShowProgress(false); setShowReview(true); }}
              summary={summary}
              onDrillWord={startWordDrill}
              onDrillPair={beginPairDrill}
              onOpenLesson={openLessonFromDiagnostics}
            />
          )}
          {showReview && (
            <ReviewScreen
              accuracy={loadAccuracy(language.id)}
              lessons={latinLessons}
              onBack={() => setShowReview(false)}
              onPracticeLesson={openAIPractice}
              summary={summary}
              onDrillWord={startWordDrill}
              onDrillPair={beginPairDrill}
              onOpenLesson={openLessonFromDiagnostics}
              onReportBug={() => openBugReport({ screen: "review" })}
            />
          )}
          {showAudio && (
            <AudioPlayerScreen
              lessons={latinLessons}
              unlockedLessons={lesson.unlockedLessons}
              defaultLessonId={audioDefaultLessonId}
              onBack={() => setShowAudio(false)}
              onReportBug={() => openBugReport({ screen: "audio-player" })}
            />
          )}
          {showRecite && (
            <RecitationScreen
              lessons={latinLessons}
              unlockedLessons={lesson.unlockedLessons}
              defaultLessonId={lesson.currentLesson.id}
              pronMode={pronMode}
              onBack={() => setShowRecite(false)}
              onReportBug={() => openBugReport({ screen: "recitation" })}
            />
          )}
          {showSleepAudio && (
            <WindowFrame
              title="Sleep Audio"
              onBack={() => setShowSleepAudio(false)}
              variant="overlay"
              onReportBug={() => openBugReport({ screen: "sleep-audio" })}
            >
              <SleepAudioScreen
                lessons={latinLessons}
                completedLessonIds={completedLessonIds}
                events={diagnosticsEvents}
                pronMode={pronMode}
                language={language.id}
                onBack={() => setShowSleepAudio(false)}
              />
            </WindowFrame>
          )}
          {unitReview && (
            <WindowFrame
              title={`Unit ${unitReview.unit.unitNumber} Review`}
              onBack={() => setUnitReview(null)}
              variant="overlay"
              // FIX-B: the unit-review quiz surface can file a report in place.
              onReportBug={() => openBugReport({ screen: "unit-review" })}
            >
              <UnitReviewScreen
                unit={unitReview.unit}
                items={unitReview.items}
                session={unitReview.session}
                pronMode={pronMode}
                onRateItem={rateUnitReviewItem}
                onComplete={completeUnitReview}
                onExit={() => setUnitReview(null)}
              />
            </WindowFrame>
          )}
        </>
      );

    case "teaching":
      // In the four-phase flow the teaching screen runs the taught phase:
      // completion fires PHASE_TEACH_COMPLETE (→ memorized), Skip / Exit
      // abandon the run (PHASE_RESET → menu). On a memorized→taught bounce
      // the engine sets reviewMode + reTeachStepIndex so only the mismatched
      // step is re-presented before the comprehension check re-runs.
      if (lesson.fourPhase) {
        return (
          <TeachingScreen
            lesson={lesson.currentLesson}
            lessonNumber={lesson.currentLessonNumber}
            reviewMode={lesson.fourPhase.reviewMode}
            reTeachStepIndex={lesson.fourPhase.reTeachStepIndex}
            onComplete={lesson.completePhaseTeaching}
            onSkip={lesson.resetPhase}
            onExit={lesson.resetPhase}
            onReportBug={() =>
              openBugReport({
                screen: "teaching",
                lessonId: lesson.currentLesson.id,
                lessonNumber: lesson.currentLessonNumber,
                phase: "taught",
              })
            }
          />
        );
      }
      return (
        <TeachingScreen
          lesson={lesson.currentLesson}
          lessonNumber={lesson.currentLessonNumber}
          onComplete={lesson.completeTeaching}
          onSkip={lesson.skipTeaching}
          onReportBug={() =>
            openBugReport({
              screen: "teaching",
              lessonId: lesson.currentLesson.id,
              lessonNumber: lesson.currentLessonNumber,
            })
          }
        />
      );

    // ── Four-phase drill loop (STEP 3 loop, STEP 4 generators) ──────────
    // memorized = template drills; quizzed/incorporated = the REAL translation
    // and CompoundFrame-passage generators (STEP 4 re-enabled them over the
    // learned universe). The key remounts the screen when the phase advances
    // so the drill loop restarts fresh per phase.
    case "memorized":
    case "quizzed":
    case "incorporated": {
      const run = lesson.fourPhase;
      if (!run || run.phase === "taught") return null;
      return (
        <PhaseDrillScreen
          key={`${lesson.currentLesson.id}-${run.phase}`}
          phase={run.phase}
          lesson={lesson.currentLesson}
          run={run}
          pronMode={pronMode}
          distractorLessons={latinLessons}
          onAttempt={(correct, reTeachStepIndex, passingConcepts) =>
            lesson.recordPhaseAttempt(correct, passingConcepts, reTeachStepIndex)
          }
          onQuit={lesson.resetPhase}
          onReportBug={() =>
            openBugReport({
              screen: run.phase,
              lessonId: lesson.currentLesson.id,
              lessonNumber: lesson.currentLessonNumber,
              phase: run.phase,
            })
          }
        />
      );
    }

    case "intro":
      return (
        <LessonIntro
          lesson={lesson.currentLesson}
          totalLessons={lesson.totalLessons}
          lessonNumber={lesson.currentLessonNumber}
          pronMode={pronMode}
          onStart={lesson.startLesson}
          onBack={lesson.backToMenu}
          onOpenAIPractice={openAIPractice}
          // Urgent fix (2026-08-19): vocab 🔊 was toggle-blind (always
          // ecclesiastical default). Pass the active mode so the spoken form
          // follows the pronunciation toggle (audit G9 minimal).
          onSpeakLeft={(t) => speakLatin(t, pronMode)}
          onReportBug={() =>
            openBugReport({
              screen: "intro",
              lessonId: lesson.currentLesson.id,
              lessonNumber: lesson.currentLessonNumber,
            })
          }
        />
      );

    case "exercise":
      return (
        <ExerciseScreen
          lesson={lesson.currentLesson}
          exerciseIdx={lesson.exerciseIdx}
          lessonNumber={lesson.currentLessonNumber}
          pronMode={pronMode}
          allLessons={latinLessons}
          onComplete={(detail: ExerciseResultDetail) => {
            recordAccuracy(`lesson-${lesson.currentLesson.id}`, detail.correct, language.id);
            recordLessonAttempt({ lesson: lesson.currentLesson, exerciseIdx: lesson.exerciseIdx, detail, language: language.id, allLessons: latinLessons });
            lesson.completeExercise(detail.correct);
          }}
          onQuit={lesson.backToMenu}
          onReportBug={() =>
            openBugReport({
              screen: "exercise",
              lessonId: lesson.currentLesson.id,
              lessonNumber: lesson.currentLessonNumber,
              exerciseId: lesson.currentLesson.exercises[lesson.exerciseIdx]?.id ?? null,
            })
          }
        />
      );

    case "complete": {
      // A four-phase run completes via the incorporated phase passing — the
      // hook's recordPhaseAttempt already wrote progress + unlocked the next
      // lesson, so skip the legacy saveProgress here (it would clobber with
      // empty results[]), and show the drill-phase tallies on the complete
      // screen. Legacy completion (fourPhase null) is unchanged.
      const phaseRun = lesson.fourPhase;
      if (!phaseRun) {
        saveProgress(lesson.currentLesson.id, lesson.correctCount, lesson.totalAnswered, language.id);
      }
      // Improvement streak: idempotent per UTC date key (StrictMode-safe) —
      // below-floor days are no-ops (pause, not break).
      recordStreakDay(language.id);
      const tally = phaseRun ? sumPhaseTallies(phaseRun) : null;
      const nextIdx = lesson.currentLessonIdx + 1;
      const nextLesson = latinLessons[nextIdx];
      return (
        <LessonCompleteScreen
          lesson={lesson.currentLesson}
          totalLessons={lesson.totalLessons}
          lessonNumber={lesson.currentLessonNumber}
          correct={tally ? tally.correct : lesson.correctCount}
          total={tally ? tally.attempts : lesson.totalAnswered}
          isLastLesson={lesson.isLastLesson}
          onNext={phaseRun && nextLesson
            ? () => lesson.startPhaseLesson(nextIdx, nextLesson.id)
            : lesson.nextLesson}
          onRestart={phaseRun
            ? () => lesson.startPhaseLesson(lesson.currentLessonIdx, lesson.currentLesson.id)
            : lesson.restartLesson}
          onBack={phaseRun ? lesson.resetPhase : lesson.backToMenu}
          onOpenAIPractice={openAIPractice}
          onOpenDrill={openDrill}
          onReportBug={() =>
            openBugReport({
              screen: "complete",
              lessonId: lesson.currentLesson.id,
              lessonNumber: lesson.currentLessonNumber,
            })
          }
        />
      );
    }

    case "drill":
      if (pendingPair && !drillCards) {
        // Pair-drill intro phase (UI-spec §6.1); Start builds the deck.
        return (
          <PairDrillScreen
            pair={pendingPair}
            glossA={conceptGloss(pendingPair.a, latinLessons)}
            glossB={conceptGloss(pendingPair.b, latinLessons)}
            onStart={() => startPairDrill(pendingPair)}
            onBack={exitDiagnosticsDrill}
            // FIX-B: the pair-drill intro can file a report in place.
            onReportBug={() => openBugReport({ screen: "pair-drill" })}
          />
        );
      }
      return drillCards && drillCards.length > 0 ? (
        <DrillView
          key={drillCards.map((c) => c.id).join(",")}
          cards={drillCards}
          onExit={drillMeta ? exitDiagnosticsDrill : lesson.backToMenu}
          onRestartMissed={restartMissed}
          pronMode={pronMode}
          title={drillMeta?.title}
          reference={drillMeta?.reference}
          exitLabel={drillMeta?.exitLabel}
          instructionOverride={drillMeta?.instructionOverride}
          badgeLine={drillMeta?.badgeLine}
          onReportBug={() =>
            openBugReport({
              screen: "drill",
              lessonId: lesson.currentLesson.id,
              lessonNumber: lesson.currentLessonNumber,
            })
          }
        />
      ) : (
        <DrillSetup
          drillMode={drillMode}
          drillCount={drillCount}
          onModeChange={(mode) => setDrillMode(mode as DrillKind | "mixed")}
          onCountChange={(count) => setDrillCount(count as 10 | 20 | "all")}
          onPronModeChange={(mode) => settingsEngine.updateSettings({ pronMode: mode })}
          onStart={startDrill}
          onBack={lesson.backToMenu}
          recommendation={recommendation}
          onDoRecommended={() => doRecommended()}
          // FIX-B: the drill-setup surface can file a report in place.
          onReportBug={() => openBugReport({ screen: "drill-setup" })}
        />
      );

    case "placement":
      return (
        <PlacementTest
          engine={placement}
          unitBased
          // FIX-B: the placement surface can file a report in place.
          onReportBug={() => openBugReport({ screen: "placement" })}
        />
      );

    case "ai-practice":
      return (
        <AIPracticeScreen
          lesson={aiLesson}
          pronMode={pronMode}
          onBack={lesson.backToMenu}
          aiEnabled={settingsEngine.settings.aiEnabled}
          recommendation={recommendation}
          onDoRecommended={() => doRecommended("ai")}
        />
      );

    default:
      return null;
    }
  })();

  // QA-9 fix (bugfix batch 2): the ONE BugReportDialog hoisted above the
  // screen switch — in-lesson 🪲 buttons set bugContext from teaching / drill /
  // intro / exercise / complete, but the dialog previously mounted only in the
  // menu branch, so those clicks did nothing. Overlay variant covers any screen.
  return (
    <>
      {screenView}
      {showBugReportOpen && (
        <BugReportDialog
          context={bugContext ?? { screen: "menu" }}
          language={language.id}
          onBack={() => setBugContext(null)}
        />
      )}
    </>
  );
}
