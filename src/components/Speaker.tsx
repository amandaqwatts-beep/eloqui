/**
 * Speaker.tsx — the ONE speaker control for every audio surface
 * (audio-overhaul-v2 Parts 1+2). Vocab rows (Latin + English), drill cards,
 * read-alouds and any future surface render this; export rides along.
 *
 * - Click → the unified voice stage (audioCore.startVoice): Latin speaks our
 *   in-house synth when it is active (macron length + §§9–13 stress), the
 *   Web-Speech ladder otherwise; English speaks the ladder until Part 3's
 *   neural voice slots in. One voice, no technical choices for the learner.
 * - ⬇ export: shown when the SAME renderer can produce a .wav (Latin + synth)
 *   — "because the synthesis is ours, export works and for free."
 * - SSR-safe: buttons render server-side, availability resolves after mount.
 */

import { useEffect, useState } from "react";
import { speakText } from "~/engine/audioCore";
import { exportLatinWav, isSynthEngineActive } from "~/engine/speech";
import type { LatinMode } from "~/engine/ipaConverter";

interface Props {
  text: string;
  /** Which voice serves it (English → ladder until the neural voice lands). */
  lang?: "latin" | "english";
  pronMode?: LatinMode;
  rate?: number;
  /** Verbatim string for the ladder fallback (Pronunciation-column respellings). */
  fallbackSpokenText?: string;
  /** Accessible label; defaults to `Hear <text>`. */
  label?: string;
  title?: string;
  /** Bigger touch target for card surfaces. */
  size?: "sm" | "lg";
  /** Force-hide the export control (row space is tight). */
  noExport?: boolean;
  className?: string;
}

export default function Speaker({
  text,
  lang = "latin",
  pronMode = "ecclesiastical",
  rate,
  fallbackSpokenText,
  label,
  title,
  size = "sm",
  noExport,
  className,
}: Props) {
  // Mounted flag keeps SSR/hydration honest: the export control renders hidden
  // until the client confirms the synth path is available (same pattern the
  // vocab table used before unification).
  const [mounted, setMounted] = useState(false);
  useEffect(() => setMounted(true), []);
  const synthOn = mounted && isSynthEngineActive();
  const canExport = lang === "latin" && synthOn && !noExport;

  const speak = () =>
    speakText(
      { text, lang },
      { mode: pronMode, rate, fallbackSpokenText: lang === "latin" ? fallbackSpokenText : undefined },
    );

  const btnBase = size === "lg" ? "text-lg" : "text-base";
  return (
    <span className={`inline-flex items-center ${className ?? ""}`}>
      <button
        type="button"
        onClick={speak}
        aria-label={label ?? `Hear ${text}`}
        title={title ?? (lang === "latin" && synthOn ? "Hear it (our voice)" : "Hear it")}
        className={`${btnBase} leading-none`}
      >
        🔊
      </button>
      {canExport && (
        <button
          type="button"
          onClick={() => exportLatinWav(text, pronMode)}
          aria-label={`Export ${text} audio as .wav`}
          title={`Export ${text} as .wav`}
          className="ml-0.5 text-sm leading-none"
        >
          ⬇
        </button>
      )}
    </span>
  );
}
