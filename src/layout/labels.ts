// Flèches du diagramme et place de leur nom, pour toute la bande de temps.
// Les places sont calculées une seule fois : un nom glisse avec sa flèche et ne saute jamais.
import type { MessageEvent, MessageType, ModuleId, RuleId, Trace } from "../engine/types.ts";
import { ENTETE_Y, MAINTENANT, GAUCHE, suites } from "./rows.ts";
import type { Rangs } from "./rows.ts";
import type { Bande } from "./time.ts";

export interface Boite {
  x0: number;
  y0: number;
  x1: number;
  y1: number;
}
export interface Fleche {
  /** Numéros des événements représentés. */
  n: number[];
  type: MessageType;
  rule: RuleId | null;
  reponse: boolean;
  ignored: boolean;
  src: ModuleId;
  dst: ModuleId;
  sent: number;
  t: number;
  cases: number[];
  x0: number;
  y0: number;
  x1: number;
  y1: number;
}
export interface Nom extends Boite {
  texte: string;
  type: MessageType;
  n: number[];
  sent: number;
  t: number;
}

const REPONSES: ReadonlySet<MessageType> = new Set([
  "DIR_REP", "DIR_UPDATE_ACK", "READ_REPLY", "WRITE_ACK", "INVALIDATE_ACK",
  "MIGRATE_ACK", "REDIRECT", "REPLICA_ACK", "PONG",
]);

/** "READ_REQ(20)", "INVALIDATE(16..19)" ou "PING". */
export function nomDe(type: MessageType, cases: readonly number[]): string {
  const s = suites(cases.filter((c) => c >= 0));
  return s.length ? `${type}(${s.map(([a, b]) => (a === b ? a : `${a}..${b}`)).join(", ")})` : type;
}

/** Une flèche par type, trajet et instant, même pour plusieurs messages. */
export function flechesDe(trace: Trace, rangs: Rangs, bande: Bande): Fleche[] {
  const groupes = new Map<string, MessageEvent[]>();
  for (const e of trace.events) {
    if (e.kind !== "message") continue;
    const cle = [e.t, e.type, e.src, e.at].join();
    groupes.set(cle, [...(groupes.get(cle) ?? []), e]);
  }
  const fleches = [...groupes.values()].map((g): Fleche => {
    const e = g[0]!;
    return {
      n: g.map((m) => m.n), type: e.type, rule: e.rule, reponse: REPONSES.has(e.type), ignored: e.ignored === true,
      src: e.src, dst: e.at, sent: e.sent, t: e.t, cases: g.map((m) => m.fields.index),
      x0: bande.x(e.sent), y0: rangs.y[e.src], x1: bande.x(e.t), y1: rangs.y[e.at],
    };
  });
  // Deux types sur le même trajet au même instant : côte à côte.
  fleches.forEach((f, i) => {
    const suivantes = fleches.slice(i + 1).filter((g) => g.t === f.t && g.src === f.src && g.dst === f.dst).length;
    f.x0 -= 8 * suivantes;
    f.x1 -= 8 * suivantes;
  });
  return fleches;
}

/** Longueur de la pointe d'une flèche, puis sa demi-largeur. */
export const POINTE = { fine: [12, 5], epaisse: [14, 6.5] } as const;
/** Distance entre la croix d'un message perdu et le rang de N5. */
export const RECUL_PERDU = 20;

/** Bout de la flèche quand une part p du trajet est faite. */
export function bout(f: Fleche, p: number): [x: number, y: number] {
  const dx = f.x1 - f.x0;
  const dy = f.y1 - f.y0;
  const fin = f.ignored ? 1 - RECUL_PERDU / Math.hypot(dx, dy) : 1;
  const q = Math.min(p, fin);
  return [f.x0 + dx * q, f.y0 + dy * q];
}

export const NOM_TAILLE = 14;
const NOM_HAUT = 17;
/** Les instants occupent le haut du diagramme. */
const SOMMET = ENTETE_Y + 9;

function boitePointe(f: Fleche): Boite {
  const [x, y] = bout(f, 1);
  if (f.ignored) return { x0: x - 8, y0: y - 8, x1: x + 8, y1: y + 8 };
  const l = Math.hypot(f.x1 - f.x0, f.y1 - f.y0);
  const bx = x - ((f.x1 - f.x0) / l) * POINTE.epaisse[0];
  const by = y - ((f.y1 - f.y0) / l) * POINTE.epaisse[0];
  const m = POINTE.epaisse[1];
  return { x0: Math.min(x, bx) - m, y0: Math.min(y, by) - 2, x1: Math.max(x, bx) + m, y1: Math.max(y, by) + 2 };
}
const touche = (a: Boite, b: Boite, marge = 0) =>
  a.x0 < b.x1 + marge && b.x0 < a.x1 + marge && a.y0 < b.y1 + marge && b.y0 < a.y1 + marge;

/** Abscisse de la flèche à la hauteur y, ramenée à ses extrémités. */
const xA = (f: Fleche, y: number) =>
  f.x0 + (f.x1 - f.x0) * Math.min(1, Math.max(0, (y - f.y0) / (f.y1 - f.y0)));

/** Vrai si la flèche passe dans la boîte. Aucune flèche n'est horizontale. */
function traverse(f: Fleche, b: Boite): boolean {
  const haut = Math.max(b.y0, Math.min(f.y0, f.y1));
  const bas = Math.min(b.y1, Math.max(f.y0, f.y1));
  if (haut >= bas) return false;
  const [g, d] = [xA(f, haut), xA(f, bas)].sort((a, c) => a - c) as [number, number];
  return g < b.x1 && d > b.x0;
}

export type Mesure = (texte: string) => number;

export function nomsDe(fleches: readonly Fleche[], rangs: Rangs, mesure: Mesure, croix: Boite): Nom[] {
  const pointes = [...fleches.map(boitePointe), croix];
  const noms: Nom[] = [];
  for (const groupe of groupesDe(fleches)) {
    const f = groupe[0]!;
    const texte = nomDe(f.type, f.cases);
    const largeur = mesure(texte) + 4;
    const pres = (b: Boite) => b.x1 > f.x0 - 450 && b.x0 < f.x1 + 260;
    const pointesPres = pointes.filter(pres);
    const nomsPres = noms.filter(pres);
    const autres = fleches.filter((a) => !groupe.includes(a) && a.x1 > f.x0 - 450 && a.x0 < f.x1);
    // Le nom est entier dans le diagramme au moment où le message arrive.
    const xMax = Math.max(...groupe.map((a) => a.x1)) - 4;
    const miTrajet = Math.min(...groupe.map((a) => (a.x0 + a.x1) / 2)) - 1;
    const xMin = xMax + 6 - (MAINTENANT - GAUCHE);
    let meilleur: { cout: number; boite: Boite } | null = null;

    for (let y0 = SOMMET; y0 + NOM_HAUT <= rangs.basNoms; y0 += 3) {
      const y1 = y0 + NOM_HAUT;
      for (const a of groupe) {
        const bord = Math.min(xA(a, y0), xA(a, y1)) - 4;
        for (const recul of [0, 5, 10, 15, 20, 28, 36, 45, 55, 70, 90]) {
          const x1 = Math.min(xMax, bord - recul);
          const boite = { x0: x1 - largeur, y0, x1, y1 };
          if (boite.x0 < xMin) continue;
          if (nomsPres.some((n) => touche(n, boite, 2)) || pointesPres.some((p) => touche(p, boite, 1))) continue;
          const loin = Math.max(0, y0 - Math.max(a.y0, a.y1), Math.min(a.y0, a.y1) - y1);
          const milieu = Math.abs((y0 + y1) / 2 - (a.y0 + a.y1) / 2) / Math.abs(a.y1 - a.y0);
          const cout =
            4 * autres.filter((b) => traverse(b, boite)).length +
            9 * groupe.filter((b) => traverse(b, boite)).length +
            0.35 * Math.abs(recul) +
            (loin > 0 ? 25 + loin : 0) +
            // Au bout d'une flèche, un nom se lirait comme celui de la voisine.
            30 * milieu ** 2 +
            // À mi-trajet, le nom doit déjà être entier à gauche de « maintenant ».
            (x1 > miTrajet ? 100 + x1 - miTrajet : 0);
          if (!meilleur || cout < meilleur.cout) meilleur = { cout, boite };
        }
      }
    }
    if (meilleur) noms.push({ ...meilleur.boite, texte, type: f.type, n: groupe.flatMap((a) => a.n), sent: f.sent, t: f.t });
  }
  return noms;
}

/** Flèches qui partagent un nom : même type, même instant, mêmes cases. */
function groupesDe(fleches: readonly Fleche[]): Fleche[][] {
  const r = new Map<string, Fleche[]>();
  for (const f of fleches) {
    const cle = `${f.t} ${nomDe(f.type, f.cases)}`;
    r.set(cle, [...(r.get(cle) ?? []), f]);
  }
  return [...r.values()];
}
