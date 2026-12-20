// Chiffres et dessin de la page Repères, calculés depuis la trace.
import { MESSAGE_TYPES, MODULES } from "../engine/types.ts";
import type { MessageType, ModuleId, Trace } from "../engine/types.ts";
import { UTILES } from "./inspect.ts";

export interface Lien {
  a: ModuleId;
  b: ModuleId;
  /** Messages passés sur ce lien, dans les deux sens. */
  nombre: number;
}

/** Les 21 liens du maillage complet. */
export function liensDe(trace: Trace): Lien[] {
  return MODULES.flatMap((a, i) =>
    MODULES.slice(i + 1).map((b) => ({
      a, b,
      nombre: trace.events.filter(
        (e) => e.kind === "message" && ((e.src === a && e.at === b) || (e.src === b && e.at === a)),
      ).length,
    })),
  );
}

export const RESEAU = { largeur: 420, hauteur: 350 };
export const boiteDe = (m: ModuleId): [largeur: number, hauteur: number] => (m === "S" ? [84, 30] : [40, 30]);
export const PLACES: Record<ModuleId, [x: number, y: number]> = {
  S: [216, 20], N1: [77, 79], N6: [355, 79], N2: [43, 213], N5: [389, 213], N3: [139, 321], N4: [293, 321],
};
export const epaisseur = (nombre: number) => 0.9 + nombre * 0.22;

type Point = [x: number, y: number];
export interface Etiquette {
  x: number;
  y: number;
  /** Demi-largeur et demi-hauteur du nombre, avec sa marge. */
  l: number;
  h: number;
}

/** Distance d'un point à un segment. */
export function distance([x, y]: Point, [x0, y0]: Point, [x1, y1]: Point): number {
  const [dx, dy] = [x1 - x0, y1 - y0];
  const s = Math.min(1, Math.max(0, ((x - x0) * dx + (y - y0) * dy) / (dx * dx + dy * dy)));
  return Math.hypot(x - x0 - s * dx, y - y0 - s * dy);
}

/** Pour chaque lien utilisé, l'endroit du trait où son nombre est le plus loin de tout le reste. */
export function etiquettesDe(liens: readonly Lien[]): Map<Lien, Etiquette> {
  const faites = new Map<Lien, Etiquette>();
  // Les liens les plus courts ont le moins de choix.
  const longueur = ({ a, b }: Lien) => Math.hypot(PLACES[a][0] - PLACES[b][0], PLACES[a][1] - PLACES[b][1]);
  for (const lien of liens.filter((x) => x.nombre > 0).sort((p, q) => longueur(p) - longueur(q))) {
    const [p, q] = [PLACES[lien.a], PLACES[lien.b]];
    let meilleure: Etiquette | null = null;
    let record = -Infinity;
    for (let s = 0.15; s <= 0.85; s += 0.01) {
      const ici: Point = [p[0] + s * (q[0] - p[0]), p[1] + s * (q[1] - p[1])];
      const traits = liens
        .filter((x) => x !== lien)
        .map((x) => distance(ici, PLACES[x.a], PLACES[x.b]) - epaisseur(x.nombre) / 2);
      const nombres = [...faites.values()].map((e) => Math.hypot(ici[0] - e.x, ici[1] - e.y) - 12);
      const boites = MODULES.map((m) => {
        const [l, h] = boiteDe(m);
        const [dx, dy] = [Math.abs(ici[0] - PLACES[m][0]) - l / 2, Math.abs(ici[1] - PLACES[m][1]) - h / 2];
        return Math.hypot(Math.max(0, dx), Math.max(0, dy));
      });
      const marge = Math.min(...traits, ...nombres, ...boites);
      if (marge > record) {
        record = marge;
        meilleure = { x: ici[0], y: ici[1], l: 3 + String(lien.nombre).length * 4.2, h: 8 };
      }
    }
    faites.set(lien, meilleure!);
  }
  return faites;
}

export interface LigneMessage {
  type: MessageType;
  nombre: number;
  premiere: number;
  champs: string;
}
/** Nombre et première arrivée de chaque type, avec ses champs utiles. */
export function messagesDe(trace: Trace): LigneMessage[] {
  return MESSAGE_TYPES.map((type) => {
    const recus = trace.events.filter((e) => e.type === type);
    const champs = type === "PING" || type === "PONG" ? "—" : ["index", ...UTILES[type]].join(", ");
    return { type, nombre: recus.length, premiere: recus[0]!.t, champs };
  });
}

/** 30550 donne "30,55 s". L'espace ne se coupe pas. */
export const secondes = (t: number) => `${String(t / 1000).replace(".", ",")}\u00A0s`;
export const adresseDe = (t: number) => `#t=${t / 1000}`;
