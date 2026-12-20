// Place de chaque chose dans la page, en unités (1 unité = 1 px dans une fenêtre de 1366 × 630).
import { MODULES } from "../engine/types.ts";
import type { ModuleId } from "../engine/types.ts";

export const PAGE = 1352;
export const GAUCHE = 24;
export const DROITE = 1350;
/** Bord droit du diagramme, bord gauche de la mémoire. */
export const MEMOIRE_X = 440;
export const REGLE_X = 790;
export const HAUTEUR_MIN = 630;
/** Haut du diagramme et de la mémoire, sous les onglets. */
export const HAUT = 88;
/** Centre des numéros de case. */
export const ENTETE_Y = 107;

export interface Rangs {
  hauteur: number;
  /** Centre de chaque rang. */
  y: Record<ModuleId, number>;
  cellule: number;
  /** Bas de la mémoire. */
  bas: number;
  /** Les noms de messages ne descendent jamais plus bas. */
  basNoms: number;
  legende: number;
  barre: number;
}

/** Les rangs prennent les trois quarts de la hauteur en plus, la légende le reste. */
export function rangs(hauteur: number): Rangs {
  const plus = Math.max(0, hauteur - HAUTEUR_MIN);
  const bas = 418 + 0.75 * plus;
  const serveur = 136 + 0.06 * plus;
  const pas = (bas - 1 - serveur) / 6.5;
  const y = Object.fromEntries(MODULES.map((m, i) => [m, serveur + pas * i])) as Record<ModuleId, number>;
  const legende = bas + 5 + 0.17 * plus;
  return { hauteur, y, cellule: pas - 10, bas, basNoms: legende - 3, legende, barre: hauteur - 89 };
}

/** Boîte d'un module dans le diagramme et dans Repères. */
export const boiteDe = (m: ModuleId): [largeur: number, hauteur: number] => (m === "S" ? [84, 30] : [40, 30]);

export const CASE_LARGEUR = 32;
const CASE_PAS = 34;
/** Centre de la colonne d'une case. Les cases vont par groupes de quatre. */
export const caseX = (c: number) => 532 + CASE_PAS * c + 4 * Math.floor(c / 4);

/** Suites de cases voisines : [16, 17, 20] donne [[16, 17], [20, 20]]. */
export function suites(cases: readonly number[]): [de: number, a: number][] {
  const r: [number, number][] = [];
  for (const c of [...new Set(cases)].sort((a, b) => a - b)) {
    const derniere = r.at(-1);
    if (derniere?.[1] === c - 1) derniere[1] = c;
    else r.push([c, c]);
  }
  return r;
}
