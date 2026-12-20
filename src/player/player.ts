import { positionAt, segmentAt, timeAt, TRAVEL_MS } from "../engine/timeline.ts";
import type { Segment, Timeline } from "../engine/timeline.ts";
import type { Chapter } from "../engine/types.ts";

/** L'horloge est fournie : celle du navigateur dans la page, une fausse dans les tests. */
export interface Clock {
  now(): number;
  /** Appelle `suite` à la prochaine image. Rend de quoi annuler. */
  nextFrame(suite: () => void): () => void;
}
export const SPEEDS = [0.5, 1, 2, 4] as const;
export type Speed = (typeof SPEEDS)[number];

export interface PlayerState {
  readonly t: number;
  readonly phase: Segment["kind"];
  /** "stepping" : un seul pas est en train de se jouer. */
  readonly status: "paused" | "playing" | "stepping";
  readonly speed: Speed;
}
export type Player = ReturnType<typeof createPlayer>;

/** Après une longue coupure (onglet caché), la lecture reprend sans saut. */
const MAX_FRAME_MS = 250;

export function createPlayer(ligne: Timeline, chapitres: readonly Chapter[], horloge: Clock) {
  const ecouteurs = new Set<() => void>();
  let position = 0;
  let status: PlayerState["status"] = "paused";
  let speed: Speed = 1;
  let reduit = false;
  /** Instants où s'arrêtent les boutons de pas. Le filtre peut en retirer. */
  let arrets: readonly number[] = ligne.stops;
  let arret = 0;
  let annuler: (() => void) | null = null;
  let derniere = 0;
  let etat = lire();

  function lire(): PlayerState {
    const s = segmentAt(ligne, position);
    let t = timeAt(ligne, position);
    if (reduit) {
      // Rien ne glisse : le pas apparaît complet, et un silence lu montre son milieu.
      if (s.kind === "travel" && t > s.from) t = s.to;
      if (s.kind === "silence" && status === "playing") t = (s.from + s.to) / 2;
    }
    return { t, phase: s.kind, status, speed };
  }
  function publier() {
    etat = lire();
    for (const e of ecouteurs) e();
  }
  function demarrer(mode: "playing" | "stepping", fin: number) {
    status = mode;
    arret = fin;
    if (annuler) return;
    derniere = horloge.now();
    annuler = horloge.nextFrame(image);
  }
  function arreter() {
    status = "paused";
    annuler?.();
    annuler = null;
  }

  function image() {
    const maintenant = horloge.now();
    let reste = Math.min(MAX_FRAME_MS, maintenant - derniere) * speed;
    derniere = maintenant;
    while (reste > 0 && position < arret) {
      const s = segmentAt(ligne, position);
      // Pas à pas, un trajet dure une seconde, même dans les lectures identiques.
      const allure = status === "stepping" && s.kind === "travel" ? s.ms / TRAVEL_MS : 1;
      const fin = Math.min(arret, s.start + s.ms);
      const avance = reste * allure;
      if (position + avance < fin) {
        position += avance;
        reste = 0;
      } else {
        reste -= (fin - position) / allure;
        position = fin;
      }
    }
    annuler = null;
    if (position >= arret) status = "paused";
    else annuler = horloge.nextFrame(image);
    publier();
  }

  const aller = (t: number) => {
    position = positionAt(ligne, t);
  };

  function play() {
    if (position >= ligne.total) position = 0;
    demarrer("playing", ligne.total);
    publier();
  }
  function pause() {
    arreter();
    publier();
  }
  function seek(t: number) {
    if (status === "stepping") arreter();
    aller(t);
    if (position >= ligne.total) arreter();
    publier();
  }

  return {
    getState: () => etat,
    subscribe(e: () => void) {
      ecouteurs.add(e);
      return () => {
        ecouteurs.delete(e);
      };
    },
    play,
    pause,
    toggle: () => (status === "paused" ? play() : pause()),
    seek,
    /** Joue un pas puis s'arrête. Un deuxième appui va tout de suite à sa fin. */
    stepForward() {
      const cible = arrets.find((x) => x > etat.t);
      if (cible === undefined) return;
      if (status === "stepping" || reduit) {
        arreter();
        aller(cible);
      } else {
        // Des pas filtrés sont sautés : seul le dernier trajet avant la cible se joue.
        const depart = ligne.stops.findLast((x) => x < cible)!;
        if (depart > etat.t) aller(depart);
        const s = segmentAt(ligne, position);
        if (s.kind === "rest") position = s.start + s.ms;
        demarrer("stepping", positionAt(ligne, cible));
      }
      publier();
    },
    stepBack() {
      const cible = arrets.findLast((x) => x < etat.t);
      arreter();
      if (cible !== undefined) aller(cible);
      publier();
    },
    nextChapter: () => seek(chapitres.find((c) => c.from > etat.t)?.from ?? ligne.stops.at(-1)!),
    previousChapter: () => seek(chapitres.findLast((c) => c.from < etat.t)?.from ?? 0),
    setStops(v: readonly number[]) {
      arrets = v;
    },
    /** Le système demande moins de mouvement : aucune flèche n'est montrée en chemin. */
    setReducedMotion(v: boolean) {
      reduit = v;
      publier();
    },
    setSpeed(v: Speed) {
      speed = v;
      publier();
    },
  };
}
