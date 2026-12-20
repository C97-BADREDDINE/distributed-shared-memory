import { silencesOf, stepsOf } from "../engine/steps.ts";
import type { Silence } from "../engine/steps.ts";
import type { MessageEvent, RuleId, Trace } from "../engine/types.ts";
import { DROITE } from "./rows.ts";

/** Un tronçon de temps dessiné entre deux abscisses. */
interface Troncon {
  from: number;
  to: number;
  x0: number;
  x1: number;
}
/** Abscisse d'un instant, proportionnelle à l'intérieur de chaque tronçon. */
function abscisse(troncons: readonly Troncon[], t: number): number {
  const s = troncons.find((k) => t <= k.to) ?? troncons.at(-1)!;
  return s.to === s.from ? (s.x0 + s.x1) / 2 : s.x0 + ((s.x1 - s.x0) * (t - s.from)) / (s.to - s.from);
}

export const COLONNE = 60;
export const COLONNE_SILENCE = 66;

export interface Bande {
  x(t: number): number;
  /** Instants écrits en haut du diagramme. */
  instants: number[];
  silences: Silence[];
}
/** Bande de temps du diagramme : elle glisse vers la gauche, sans jamais changer. */
export function bandeDe(trace: Trace): Bande {
  const silences = silencesOf(trace);
  const debuts = new Set(silences.map((s) => s.from));
  const instants = [0, ...stepsOf(trace).map((p) => p.t)];
  const troncons: Troncon[] = [];
  let x = 0;
  [...instants, trace.end].slice(1).forEach((to, i) => {
    const from = instants[i]!;
    const x1 = x + (debuts.has(from) ? COLONNE_SILENCE : COLONNE);
    troncons.push({ from, to, x0: x, x1 });
    x = x1;
  });
  return { x: (t) => abscisse(troncons, t), instants, silences };
}

export const BARRE_X = 150;
/** À cette distance d'un pas, la poignée s'y pose. */
const AIMANT = 3;
export interface Barre {
  x(t: number): number;
  /** Instant sous une abscisse. Près d'un pas, c'est exactement ce pas. */
  t(x: number): number;
  segments: (Troncon & { silence: boolean })[];
  chapitres: { id: string; x: number }[];
  /** Instants où arrivent des messages : leur nombre et la règle du dernier. */
  traits: { t: number; x: number; nombre: number; rule: RuleId | null; messages: MessageEvent[] }[];
  /** Abscisse de la panne de N5. */
  panne: number;
}
/** Barre de temps : silences tous égaux, chapitres d'autant plus larges qu'ils ont de pas. */
export function barreDe(trace: Trace): Barre {
  const pas = stepsOf(trace);
  const silences = silencesOf(trace);
  const actifs = silences.slice(1).map((s, i) => ({ from: silences[i]!.to, to: s.from }));
  const largeur = (a: Silence) => 24 + 11 * (pas.filter((p) => p.t > a.from && p.t <= a.to).length) ** (2 / 3);
  const libre = DROITE - BARRE_X - actifs.reduce((n, a) => n + largeur(a), 0);

  const segments: Barre["segments"] = [];
  let x0 = BARRE_X;
  const ajouter = (s: Silence, l: number, silence: boolean) => {
    segments.push({ ...s, x0, x1: x0 + l, silence });
    x0 += l;
  };
  silences.forEach((s, i) => {
    ajouter(s, libre / silences.length, true);
    const a = actifs[i];
    if (a) ajouter(a, largeur(a), false);
  });

  const x = (t: number) => abscisse(segments, t);
  const instantPanne = trace.events.find((e) => e.type === "timerTCrash")!.t;
  const panne = segments.find((s) => !s.silence && s.from === instantPanne)!;
  // La panne n'a pas de durée : sa poignée se place au milieu de son segment.
  const xPrecis = (t: number) => (t === instantPanne ? (panne.x0 + panne.x1) / 2 : x(t));
  const arrets = [0, ...pas.map((p) => p.t), trace.end];
  return {
    x: xPrecis,
    t(abscisse) {
      const x = Math.min(DROITE, Math.max(BARRE_X, abscisse));
      const proche = arrets.reduce((a, b) => (Math.abs(xPrecis(b) - x) < Math.abs(xPrecis(a) - x) ? b : a));
      if (Math.abs(xPrecis(proche) - x) <= AIMANT) return proche;
      const s = segments.find((k) => x <= k.x1) ?? segments.at(-1)!;
      return Math.round(s.from + ((s.to - s.from) * (x - s.x0)) / (s.x1 - s.x0));
    },
    segments,
    chapitres: trace.chapters.map((c) => ({ id: c.id, x: segments.find((s) => !s.silence && s.from === c.from)!.x0 })),
    traits: pas.flatMap((p) => {
      const m = p.events.filter((e) => e.kind === "message");
      return m.length ? [{ t: p.t, x: x(p.t), nombre: m.length, rule: m.at(-1)!.rule, messages: m }] : [];
    }),
    panne: (panne.x0 + panne.x1) / 2,
  };
}
