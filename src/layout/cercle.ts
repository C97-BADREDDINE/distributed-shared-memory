// Le diagramme : le serveur au centre, les six nœuds autour, et les courbes qui les relient.
import { MODULES, NODES } from "../engine/types.ts";
import type { ModuleId } from "../engine/types.ts";
import { boiteDe, GAUCHE, HAUT, MEMOIRE_X } from "./rows.ts";
import type { Rangs } from "./rows.ts";

export type Point = [x: number, y: number];
/** Départ, point de contrôle, arrivée. */
export type Courbe = [Point, Point, Point];
export interface Boite {
  x0: number;
  y0: number;
  x1: number;
  y1: number;
}
export type Places = Record<ModuleId, Point>;

/** N1 en haut à gauche, puis dans le sens des aiguilles d'une montre. */
export function placesDe(rangs: Rangs): Places {
  const [l, h] = boiteDe("N1");
  const [haut, bas] = [HAUT + 6, rangs.bas - 4];
  const rayon = Math.min((bas - haut - h) / 2 / Math.sin(Math.PI / 3), (MEMOIRE_X - GAUCHE - l - 8) / 2);
  const centre: Point = [(GAUCHE + MEMOIRE_X) / 2 - 2, (haut + bas) / 2];
  const noeuds = NODES.map((n, i): [ModuleId, Point] => {
    const angle = ((i - 2) * Math.PI) / 3;
    return [n, [centre[0] + rayon * Math.cos(angle), centre[1] + rayon * Math.sin(angle)]];
  });
  return { S: centre, ...Object.fromEntries(noeuds) } as Places;
}

export function boiteA(places: Places, m: ModuleId, marge = 0): Boite {
  const [x, y] = places[m];
  const [l, h] = boiteDe(m);
  return { x0: x - l / 2 - marge, y0: y - h / 2 - marge, x1: x + l / 2 + marge, y1: y + h / 2 + marge };
}

export function pointA([a, b, c]: Courbe, s: number): Point {
  const [p, q, r] = [(1 - s) ** 2, 2 * s * (1 - s), s * s];
  return [p * a[0] + q * b[0] + r * c[0], p * a[1] + q * b[1] + r * c[1]];
}
/** Morceau de la courbe entre deux parts du trajet. */
export function morceau(k: Courbe, de: number, a: number): Courbe {
  const [p, q, r] = [(1 - de) * (1 - a), de * (1 - a) + a * (1 - de), de * a];
  const milieu: Point = [p * k[0][0] + q * k[1][0] + r * k[2][0], p * k[0][1] + q * k[1][1] + r * k[2][1]];
  return [pointA(k, de), milieu, pointA(k, a)];
}
export const longueurDe = ([a, , c]: Courbe) => Math.hypot(c[0] - a[0], c[1] - a[1]);

/** Écart entre un aller et un retour, puis leur courbure. */
const ECART = 5;
const COURBURE = 7;
/** Deux messages partis ensemble sur le même trajet : leurs deux écarts, côte à côte jusqu'au bout. */
const ECARTS_DE_PAIRE = [1, 14] as const;

/**
 * Courbe d'un message, d'un bord à l'autre. Elle passe à gauche du trajet droit :
 * un aller et son retour sont donc de deux côtés, et les nœuds opposés se parlent autour du serveur.
 */
export function courbeDe(places: Places, src: ModuleId, dst: ModuleId, rang?: 0 | 1): Courbe {
  const [a, b] = [places[src], places[dst]];
  const l = Math.hypot(b[0] - a[0], b[1] - a[1]);
  const [nx, ny] = [(b[1] - a[1]) / l, (a[0] - b[0]) / l];
  const opposes = src !== "S" && dst !== "S" && Math.abs(MODULES.indexOf(src) - MODULES.indexOf(dst)) === 3;
  const [ls, hs] = boiteDe("S");
  const creux = opposes ? (Math.abs(nx) * ls + Math.abs(ny) * hs) / 2 + 12 : COURBURE;
  const bord = rang === undefined ? ECART : ECARTS_DE_PAIRE[rang];
  const ventre = 2 * creux + bord;
  const entiere: Courbe = [
    [a[0] + nx * bord, a[1] + ny * bord],
    [(a[0] + b[0]) / 2 + nx * ventre, (a[1] + b[1]) / 2 + ny * ventre],
    [b[0] + nx * bord, b[1] + ny * bord],
  ];
  const dans = (m: ModuleId, s: number) => {
    const { x0, y0, x1, y1 } = boiteA(places, m, 3);
    const [x, y] = pointA(entiere, s);
    return x > x0 && x < x1 && y > y0 && y < y1;
  };
  let [de, fin] = [0, 1];
  while (dans(src, de)) de += 0.002;
  while (dans(dst, fin)) fin -= 0.002;
  return morceau(entiere, de, fin);
}
