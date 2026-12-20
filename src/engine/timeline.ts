import { silencesOf, stepsOf } from "./steps.ts";
import type { Trace } from "./types.ts";

// Durées à la vitesse ×1 (plan, section 6).
export const TRAVEL_MS = 1000;
export const FAST_TRAVEL_MS = 200;
export const MIN_REST_MS = 1000;
export const MIN_SILENCE_MS = 1500;
export const CHARS_PER_SECOND = 17;
/** Les 18 lectures identiques de d1 : après la première, jusqu'au dernier READ_REPLY. */
export const FAST_FROM = 10200;
export const FAST_TO = 13800;
export const isFast = (t: number) => FAST_FROM < t && t <= FAST_TO;

/** Textes dont la longueur fixe le temps de lecture. */
export interface ReadingTexts {
  steps: { t: number; effect: string }[];
  silences: { from: number; effect: string }[];
}
export interface Segment {
  /** Un message voyage, l'image attend que la phrase soit lue, ou rien ne se passe. */
  kind: "travel" | "rest" | "silence";
  from: number;
  to: number;
  /** Début et durée dans le temps du spectateur, à la vitesse ×1. */
  start: number;
  ms: number;
}
export interface Timeline {
  segments: Segment[];
  total: number;
  /** 0, les instants des pas, et la fin. */
  stops: number[];
}

export function buildTimeline(trace: Trace, textes: ReadingTexts): Timeline {
  const phrases = new Map(textes.steps.map((p) => [p.t, p.effect]));
  const phrasesSilence = new Map(textes.silences.map((s) => [s.from, s.effect]));
  const silences = new Set(silencesOf(trace).map((s) => s.from));
  const lecture = (source: Map<number, string>, t: number, minimum: number) => {
    const phrase = source.get(t);
    if (phrase === undefined) throw new Error(`phrase manquante à ${t} ms`);
    // Durées entières : les frontières des segments restent exactes.
    return Math.max(minimum, Math.round((phrase.length / CHARS_PER_SECOND) * 1000));
  };

  const segments: Segment[] = [];
  let total = 0;
  const ajouter = (kind: Segment["kind"], from: number, to: number, ms: number) => {
    segments.push({ kind, from, to, start: total, ms });
    total += ms;
  };
  const avancer = (from: number, to: number) => {
    if (silences.has(from)) ajouter("silence", from, to, lecture(phrasesSilence, from, MIN_SILENCE_MS));
    else ajouter("travel", from, to, isFast(to) ? FAST_TRAVEL_MS : TRAVEL_MS);
  };

  const instants = stepsOf(trace).map((p) => p.t);
  let avant = 0;
  for (const t of instants) {
    avancer(avant, t);
    // Pendant les lectures identiques, une seule légende reste affichée : pas de repos.
    if (!isFast(t)) ajouter("rest", t, t, lecture(phrases, t, MIN_REST_MS));
    avant = t;
  }
  avancer(avant, trace.end);
  return { segments, total, stops: [0, ...instants, trace.end] };
}

/** Segment en cours. À une frontière, c'est celui qui commence. */
export function segmentAt(ligne: Timeline, position: number): Segment {
  return ligne.segments.findLast((s) => s.start <= position) ?? ligne.segments[0]!;
}

/** Instant simulé pour une position du spectateur. */
export function timeAt(ligne: Timeline, position: number): number {
  const s = segmentAt(ligne, position);
  return s.from + (s.to - s.from) * Math.min(1, (position - s.start) / s.ms);
}

/** Position du spectateur pour un instant simulé. Sur un pas, c'est le début de son repos. */
export function positionAt(ligne: Timeline, t: number): number {
  if (t <= 0) return 0;
  const s = ligne.segments.find((x) => (x.kind === "rest" ? t === x.from : x.from < t && t < x.to));
  if (s) return s.kind === "rest" ? s.start : s.start + (s.ms * (t - s.from)) / (s.to - s.from);
  // Pas sans repos (lectures identiques) : début du segment suivant.
  return ligne.segments.find((x) => x.from === t)?.start ?? ligne.total;
}
