import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import type { Lesson } from "~/data/latinLessons";
import { createAudioLoop, type AudioLoopState } from "~/engine/audioPlayer";
import { expandListenQueue, listenShuffleWeights, shuffleListenQueue, type ListenUnit } from "~/engine/listenQueue";
import { loadDiagnostics } from "~/engine/storage";
import {
  LISTEN_EXPORT_QUALITIES,
  estimateListenWavDurationSec,
  exportListenQueueWav,
  formatWavSize,
  wavBytesForDuration,
} from "~/engine/listenExport";
import { ensureNeuralVoiceLoaded, isNeuralVoiceReady } from "~/engine/neuralVoice";
import WindowFrame from "~/components/WindowFrame";

interface Props {
  lessons: Lesson[];
  unlockedLessons: number;
  /** AUDIO_SEAM (placement scope 2026-12-27, step 3): the content kind the
   *  screen opens on. Optional — default "current" (Book 1's historical
   *  behavior). Book 2 opens on "vocab" so its default pool IS the scope's
   *  latin2SpineVocabThrough(frontier): all unlocked = section + all prior. */
  defaultKind?: string;
  /** AUDIO_SEAM (same step): the lesson the "Current vocab" picker opens on —
   *  the route passes the student's frontier lesson so a placed student hears
   *  their own position first, not lesson 1. Optional; absent → lesson 1. */
  defaultLessonId?: number;
  onBack: () => void;
  /** Beta bug-report affordance (PR #78 pattern): optional; the route renders
   *  the ONE BugReportDialog — this only captures the context (bug-4). */
  onReportBug?: () => void;
}

export default function AudioPlayerScreen({
  lessons,
  unlockedLessons,
  defaultKind,
  defaultLessonId,
  onBack,
  onReportBug,
}: Props) {
  const [lessonId, setLessonId] = useState(defaultLessonId ?? 1);
  const [kind, setKind] = useState(defaultKind ?? "current");
  const [repeat, setRepeat] = useState(3);
  const [pause, setPause] = useState(800);
  const [rate, setRate] = useState(0.85);
  const [loop, setLoop] = useState(false);
  const [includeEnglish, setIncludeEnglish] = useState(true);
  // Owner 12-27/28 (latin2-placement-audio-scope "Owner answers"): the
  // Listen screen's English handling is three explicit controls. Defaults
  // keep today's shape exactly — block order, Latin leads, English on.
  const [alternate, setAlternate] = useState(false);
  const [englishFirst, setEnglishFirst] = useState(false);
  // Intelligent shuffle (owner report #9, 12-27): OFF by default; ON the
  // queue is reordered weighted-random so missed words surface earlier and
  // the same word never sounds twice in a row (see listenQueue.ts).
  const [shuffle, setShuffle] = useState(false);
  // Step 4 (scope 12-27): the queue exports as ONE downloadable .wav. The
  // default quality is the LEAD's 22.05 kHz decision (≈2.6 MB/min).
  const [exportRate, setExportRate] = useState<number>(LISTEN_EXPORT_QUALITIES[0].sampleRate);
  const [exporting, setExporting] = useState(false);
  // Owner 12-28 ("Yes English download"): the export loads the English neural
  // voice on demand — the busy state shows that phase and per-item progress.
  const [exportStatus, setExportStatus] = useState<string | null>(null);
  const [state, setState] = useState<AudioLoopState>({
    playing: false,
    paused: false,
    currentItemIndex: 0,
    currentRepeat: 0,
  });
  const available = lessons.slice(0, unlockedLessons);
  // Raw per-word units (Latin headword + optional English gloss). Toggle 3
  // (English ON/OFF) lives here: OFF simply drops the glosses.
  const units = useMemo<ListenUnit[]>(() => {
    const vals: { latin: string; english?: string }[] =
      kind === "current"
        ? (lessons.find((l) => l.id === lessonId)?.vocabulary ?? []).map((v) => ({
            latin: v.latin,
            english: v.english,
          }))
        : kind === "vocab"
          ? available.flatMap((l) =>
              (l.vocabulary ?? []).map((v) => ({ latin: v.latin, english: v.english })),
            )
          : kind === "sentences"
            ? available.flatMap((l) =>
                (l.teachingSteps ?? []).map((s) => ({
                  latin: s.exampleLatin,
                  english: s.exampleEnglish,
                })),
              )
            : available.flatMap((l) =>
                (l.referenceTable?.rows ?? []).map((r) => ({ latin: r.join(", ") })),
              );
    return includeEnglish
      ? vals.map((v) => ({ latin: v.latin, english: v.english || undefined }))
      : vals.map((v) => ({ latin: v.latin }));
    // `available` is a per-render slice derived from lessons/unlockedLessons —
    // not a dep (same as the pre-toggle memo); listing it would rebuild the
    // player every render.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [kind, lessonId, lessons, unlockedLessons, includeEnglish]);
  // Toggles 1+2 bake the playback ORDER (and the repeats) into the flat
  // queue — see listenQueue.ts. The core therefore plays each entry once.
  const expanded = useMemo(
    () =>
      expandListenQueue(units, {
        repeatEach: repeat,
        alternateEnglishLatin: alternate,
        englishFirst,
      }),
    [units, repeat, alternate, englishFirst],
  );
  // Shuffle ON: weights come from the diagnostics history (persisted wrong
  // answers per word — the same record the weak-spot system reads); a student
  // with no history gets an even shuffle. Each toggle-on re-rolls (the
  // playback core uses Math.random by default), export follows the same order.
  const weights = useMemo(
    () => (shuffle ? listenShuffleWeights(loadDiagnostics("latin"), units) : undefined),
    [shuffle, units],
  );
  const queue = useMemo(
    () =>
      shuffle
        ? // Owner 12-30 (bug-1): with Alternate on the shuffle keeps each
          // word's Latin/English pair together (weighted-random UNIT blocks),
          // so the stream alternates languages and speaks both — the scattered
          // entry order read as "only plays the first language".
          shuffleListenQueue(expanded, { weights, alternateLanguages: alternate })
        : expanded,
    [expanded, shuffle, weights, alternate],
  );
  const player = useMemo(
    () =>
      createAudioLoop({
        items: queue.items,
        repeatEach: 1, // repeats are baked into queue.items (owner toggles)
        pauseBetweenMs: pause,
        loopForever: loop,
        rate,
      }),
    [queue, pause, loop, rate],
  );
  useEffect(() => {
    const off = player.onStateChange(setState);
    return () => {
      off();
      player.stop();
    };
  }, [player]);
  // Owner 12-28 (report A: "sometimes reverts to the old bad voice for latin"):
  // the neural model used to start downloading only on the FIRST item's voice
  // use, so the early items of a cold session rode the in-house synth while
  // ~92 MB landed. Kick the load when the screen opens — fire-and-forget, no
  // audio — so the neural voice is ready (or well on its way, browser-cached
  // after the first download) by the time play is pressed.
  useEffect(() => {
    void ensureNeuralVoiceLoaded();
  }, []);
  // Owner 12-30 (bug-2: "sometimes … in the old robotic voice"): Play used to
  // start the queue immediately, so while the ~92 MB neural voice was still
  // landing the early items rode the silent fallback chain (in-house synth /
  // browser ladder). Play now AWAITS the neural voice first — bounded, since
  // the screen-open preload usually has it well on its way and a dead network
  // must not trap the button — then starts; the silent chain still covers a
  // load that fails or misses the cap, and items pick the neural voice up as
  // soon as it lands.
  const NEURAL_VOICE_WAIT_MS = 10_000;
  const [preparingVoice, setPreparingVoice] = useState(false);
  const playerRef = useRef(player);
  playerRef.current = player;
  const mountedRef = useRef(true);
  useEffect(() => {
    return () => {
      mountedRef.current = false;
    };
  }, []);
  const handlePlay = useCallback(() => {
    if (preparingVoice) return;
    if (state.playing && !state.paused) {
      player.pause();
      return;
    }
    if (state.paused) {
      player.resume();
      return;
    }
    if (isNeuralVoiceReady()) {
      player.start();
      return;
    }
    setPreparingVoice(true);
    const wait = Promise.race([
      ensureNeuralVoiceLoaded(),
      new Promise<boolean>((resolve) => setTimeout(() => resolve(false), NEURAL_VOICE_WAIT_MS)),
    ]);
    void wait
      .catch(() => false)
      .then(() => {
        if (!mountedRef.current) return;
        setPreparingVoice(false);
        playerRef.current.start();
      });
  }, [preparingVoice, state.playing, state.paused, player]);
  const current = queue.items[state.currentItemIndex];
  const cycle = queue.cycles[state.currentItemIndex] ?? 1;
  // Export estimates (owner: "offer the choice with the file-size estimate"):
  // one duration estimate for the queue as configured, bytes per quality —
  // mono 16-bit, 44-byte header. The exporter renders the SAME expanded queue
  // (repeats, alternation, language-first order all included).
  const exportSizes = useMemo(() => {
    const durationSec = estimateListenWavDurationSec(queue.items, { pauseMs: pause, rate });
    return LISTEN_EXPORT_QUALITIES.map((q) => ({ ...q, bytes: wavBytesForDuration(durationSec, q.sampleRate) }));
  }, [queue, pause, rate]);
  // Owner 12-28: English glosses ARE exported — the export loads the neural
  // English voice on demand (first time downloads ~92 MB, then cached). The
  // note tells the owner about that first-use download; if the load fails,
  // English still falls back to a short silence (Latin always exports).
  const englishNeedsVoiceLoad =
    includeEnglish && !isNeuralVoiceReady() && queue.items.some((i) => i.language === "english");
  const handleExport = useCallback(async () => {
    if (exporting || queue.items.length === 0) return;
    setExporting(true);
    setExportStatus("⏳ Preparing…");
    try {
      await exportListenQueueWav(
        queue.items,
        {
          pauseMs: pause,
          rate,
          sampleRate: exportRate,
          onProgress: (p) =>
            setExportStatus(
              p.phase === "loading-voice"
                ? "⏳ Loading the English voice…"
                : `⏳ Rendering… ${p.done}/${p.total}`,
            ),
        },
        `eloqui-listen-${kind}${kind === "current" ? `-lesson-${lessonId}` : ""}.wav`,
      );
    } finally {
      setExporting(false);
      setExportStatus(null);
    }
  }, [exporting, queue, pause, rate, exportRate, kind, lessonId]);
  return (
    <WindowFrame title="Listen" onBack={onBack} variant="overlay" onReportBug={onReportBug}>
      <main className="px-4 py-8 text-burgundy-900">
        <div className="mx-auto max-w-xl">
          <h1 className="text-3xl font-black">🎧 Listen &amp; Learn</h1>
          <div className="mt-6 space-y-4 rounded-2xl bg-white p-5 shadow">
            <label className="block font-bold">
              Content
              <select
                value={kind}
                onChange={(e) => setKind(e.target.value)}
                className="mt-1 w-full rounded-lg border p-3"
              >
                <option value="current">Current vocab</option>
                <option value="vocab">All unlocked vocab</option>
                <option value="charts">Declension charts</option>
                <option value="sentences">Example sentences</option>
              </select>
            </label>
            {kind === "current" && (
              <select
                value={lessonId}
                onChange={(e) => setLessonId(+e.target.value)}
                className="w-full rounded-lg border p-3"
              >
                {available.map((l, i) => (
                  <option key={l.id} value={l.id}>
                    Lesson {i + 1}: {l.title}
                  </option>
                ))}
              </select>
            )}
            <label className="flex items-center gap-2 font-semibold">
              <input
                type="checkbox"
                checked={includeEnglish}
                onChange={(e) => setIncludeEnglish(e.target.checked)}
              />{" "}
              Include English
            </label>
            {includeEnglish && (
              <>
                <label className="flex items-center gap-2 font-semibold">
                  <input
                    type="checkbox"
                    checked={alternate}
                    onChange={(e) => setAlternate(e.target.checked)}
                  />{" "}
                  Alternate English/Latin{" "}
                  <span className="text-xs font-normal text-gray-500">
                    {alternate
                      ? englishFirst
                        ? "(E L E L …)"
                        : "(L E L E …)"
                      : `(block: ${englishFirst ? "English" : "Latin"}×${repeat}, then ${englishFirst ? "Latin" : "English"}×${repeat})`}
                  </span>
                </label>
                <div className="flex flex-wrap items-center gap-2 font-semibold">
                  <span>First language</span>
                  <button
                    onClick={() => setEnglishFirst(true)}
                    className={`rounded-lg px-3 py-2 ${englishFirst ? "bg-gold-400" : "bg-gray-100"}`}
                  >
                    English first
                  </button>
                  <button
                    onClick={() => setEnglishFirst(false)}
                    className={`rounded-lg px-3 py-2 ${!englishFirst ? "bg-gold-400" : "bg-gray-100"}`}
                  >
                    Latin first
                  </button>
                </div>
              </>
            )}
            <div className="flex flex-wrap gap-2">
              {[1, 2, 3, 5].map((x) => (
                <button
                  onClick={() => setRepeat(x)}
                  className={`rounded-lg px-3 py-2 ${repeat === x ? "bg-gold-400" : "bg-gray-100"}`}
                  key={x}
                >
                  {x}x
                </button>
              ))}
              {[500, 1000, 2000].map((x) => (
                <button
                  onClick={() => setPause(x)}
                  className={`rounded-lg px-3 py-2 ${pause === x ? "bg-gold-400" : "bg-gray-100"}`}
                  key={x}
                >
                  {x / 1000}s
                </button>
              ))}
              {[0.7, 0.85, 1].map((x) => (
                <button
                  onClick={() => setRate(x)}
                  className={`rounded-lg px-3 py-2 ${rate === x ? "bg-gold-400" : "bg-gray-100"}`}
                  key={x}
                >
                  {x}x
                </button>
              ))}
              <button
                onClick={() => setLoop(!loop)}
                className={`rounded-lg px-3 py-2 ${loop ? "bg-gold-400" : "bg-gray-100"}`}
              >
                🔁 Loop All
              </button>
              {/* Intelligent shuffle (owner #9): weighted-random order, weak
                  words first, no word twice in a row — default OFF. */}
              <button
                onClick={() => setShuffle(!shuffle)}
                className={`rounded-lg px-3 py-2 ${shuffle ? "bg-gold-400" : "bg-gray-100"}`}
              >
                🔀 Shuffle
              </button>
            </div>
            {shuffle && (
              <p className="text-xs text-gray-500">
                {alternate
                  ? "Shuffled: words you have missed come earlier, and every word still speaks its English right after the Latin — the languages alternate throughout."
                  : "Shuffled: words you have missed come earlier, and no word plays twice in a row."}
              </p>
            )}
            <div className="my-8 text-center">
              <div className="text-3xl font-black">{current?.text ?? "Ready"}</div>
              {state.language && (
                <p className="mt-2 font-bold">
                  {/* No longer a hardcoded Italian voice (speech.ts speaks
                      mode-matched Latin via the voice ladder — voice-tts
                      improvement audit 1.5). */}
                  {state.language === "latin" ? "🗣️ Latin voice" : "🇬🇧 English voice"}
                </p>
              )}
              <p className="mt-2 text-sm text-gray-500">
                Item {queue.items.length ? state.currentItemIndex + 1 : 0} of {queue.items.length},
                repeat {cycle} of {repeat}
              </p>
            </div>
            <div className="flex justify-center gap-3">
              <button
                onClick={handlePlay}
                className="rounded-xl bg-burgundy-800 px-8 py-4 text-xl font-black text-white"
              >
                {preparingVoice
                  ? "⏳ Voice…"
                  : state.playing && !state.paused
                    ? "⏸ Pause"
                    : state.paused
                      ? "▶ Resume"
                      : "▶ Play"}
              </button>
              <button
                onClick={player.stop}
                className="rounded-xl border-2 border-burgundy-200 px-6 py-4 font-bold"
              >
                ■ Stop
              </button>
            </div>
            {/* Step 4 (scope 12-27): the whole listening list as ONE .wav —
                the queue exactly as configured, quality chosen per file size. */}
            <div className="rounded-xl border-2 border-burgundy-100 bg-cream-50 p-4">
              <p className="font-bold">⬇ Export .wav</p>
              <p className="mt-0.5 text-xs text-gray-600">
                The whole listening list — repeats, order, and pauses exactly as configured — as one downloadable file.
              </p>
              <div className="mt-3 flex flex-wrap items-center gap-2">
                {exportSizes.map((q) => (
                  <button
                    key={q.sampleRate}
                    onClick={() => setExportRate(q.sampleRate)}
                    className={`rounded-lg px-3 py-2 text-sm font-bold transition ${
                      exportRate === q.sampleRate
                        ? "bg-gold-400 text-burgundy-950"
                        : "bg-gray-100 text-burgundy-800 hover:bg-gray-200"
                    }`}
                  >
                    {q.label} mono · ≈ {formatWavSize(q.bytes)}
                  </button>
                ))}
              </div>
              {englishNeedsVoiceLoad && (
                <p className="mt-2 text-xs text-gray-600">
                  English glosses are voiced with the neural English voice — the first export loads it (~92 MB,
                  one-time). If it can't load, English exports as a short silence. Latin words always export.
                </p>
              )}
              <button
                onClick={handleExport}
                disabled={exporting || queue.items.length === 0}
                className="mt-3 w-full rounded-xl border-2 border-burgundy-800 px-6 py-3 font-black text-burgundy-900 transition hover:bg-burgundy-800 hover:text-white disabled:cursor-not-allowed disabled:opacity-40"
              >
                {exporting ? (exportStatus ?? "⏳ Rendering…") : "⬇ Export .wav"}
              </button>
            </div>
          </div>
        </div>
      </main>
    </WindowFrame>
  );
}
