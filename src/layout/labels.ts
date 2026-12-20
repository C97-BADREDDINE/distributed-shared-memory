// Flèches du diagramme et place de leur nom.
import { silencesOf } from "../engine/steps.ts";
import type { MessageEvent, MessageType, ModuleId, RuleId, Trace } from "../engine/types.ts";
import { MODULES } from "../engine/types.ts";
import { boiteA, courbeDe, longueurDe, morceau, pointA } from "./cercle.ts";
import type { Boite, Courbe, Places, Point } from "./cercle.ts";
import { GAUCHE, HAUT, MEMOIRE_X, suites } from "./rows.ts";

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
  courbe: Courbe;
}
export interface Nom extends Boite {
  texte: string;
  type: MessageType;
  n: number[];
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
export function flechesDe(trace: Trace, places: Places): Fleche[] {
  const groupes = new Map<string, MessageEvent[]>();
  for (const e of trace.events) {
    if (e.kind !== "message") continue;
    const cle = [e.t, e.type, e.src, e.at].join();
    groupes.set(cle, [...(groupes.get(cle) ?? []), e]);
  }
  const trajetDe = (e: MessageEvent) => [e.t, e.src, e.at].join();
  const tous = [...groupes.values()];
  return tous.map((g): Fleche => {
    const e = g[0]!;
    // Deux types sur le même trajet au même instant : côte à côte.
    const ensemble = tous.filter((x) => trajetDe(x[0]!) === trajetDe(e));
    const rang = ensemble.length === 2 ? (ensemble.indexOf(g) as 0 | 1) : undefined;
    const ignored = e.ignored === true;
    const courbe = courbeDe(places, e.src, e.at, rang);
    return {
      n: g.map((m) => m.n), type: e.type, rule: e.rule, reponse: REPONSES.has(e.type), ignored,
      src: e.src, dst: e.at, sent: e.sent, t: e.t, cases: g.map((m) => m.fields.index),
      courbe: ignored ? morceau(courbe, 0, 1 - RECUL_PERDU / longueurDe(courbe)) : courbe,
    };
  });
}

/** Longueur de la pointe d'une flèche, puis sa demi-largeur. */
export const POINTE = { fine: [12, 5], epaisse: [14, 6.5] } as const;
/** Distance entre la croix d'un message perdu et N5. */
const RECUL_PERDU = 14;

/** Instants d'arrivée gardés en traits fins : une lecture complète tient dans l'image. */
const PASSES = 4;

/** À l'instant t : les messages en route ou qui arrivent, et les derniers arrivés depuis le dernier silence. */
export function flechesA(trace: Trace): (fleches: readonly Fleche[], t: number) => { actuelles: Fleche[]; passees: Fleche[] } {
  const fins = silencesOf(trace).map((s) => s.to).filter((x) => x < trace.end);
  return (fleches, t) => {
    const actuelles = fleches.filter((f) => f.sent < t && t <= f.t);
    const debut = fins.findLast((x) => x <= t) ?? 0;
    const arrivees = fleches.filter((f) => f.t < t && f.sent >= debut);
    const instants = [...new Set(arrivees.map((f) => f.t))].slice(-PASSES);
    const recentes = arrivees.filter((f) => instants.includes(f.t));
    // Sur un même trajet, seul le dernier message reste.
    const passees = recentes.filter(
      (f) => ![...recentes, ...actuelles].some((g) => g.t > f.t && g.src === f.src && g.dst === f.dst),
    );
    return { actuelles, passees };
  };
}

export const NOM_TAILLE = 14;
const NOM_HAUT = 17;

/** Part du trajet où commence la pointe. */
export const debutPointe = (k: Courbe, longueur: number) => Math.max(0, 1 - longueur / longueurDe(k));

function boitePointe(f: Fleche, [l, m]: readonly [number, number]): Boite {
  const [x, y] = f.courbe[2];
  if (f.ignored) return { x0: x - 8, y0: y - 8, x1: x + 8, y1: y + 8 };
  const [bx, by] = pointA(f.courbe, debutPointe(f.courbe, l));
  return { x0: Math.min(x, bx - m), y0: Math.min(y, by - m), x1: Math.max(x, bx + m), y1: Math.max(y, by + m) };
}
const touche = (a: Boite, b: Boite, marge = 0) =>
  a.x0 < b.x1 + marge && b.x0 < a.x1 + marge && a.y0 < b.y1 + marge && b.y0 < a.y1 + marge;

const PARTS = Array.from({ length: 25 }, (_, i) => i / 24);
const traverse = (points: readonly Point[], b: Boite) =>
  points.some(([x, y]) => x > b.x0 && x < b.x1 && y > b.y0 && y < b.y1);

export type Mesure = (texte: string) => number;

/** Les noms des messages en route, à côté de leur flèche. Ils ne bougent pas pendant le trajet. */
export function nomsDe(
  actuelles: readonly Fleche[], passees: readonly Fleche[], places: Places, bas: number, mesure: Mesure,
  croix: Boite | null,
): Nom[] {
  const interdites = [
    ...MODULES.map((m) => boiteA(places, m, 2)),
    ...actuelles.map((f) => boitePointe(f, POINTE.epaisse)),
    ...passees.map((f) => boitePointe(f, POINTE.fine)),
    ...(croix ? [croix] : []),
  ];
  const traits = new Map([...actuelles, ...passees].map((f) => [f, PARTS.map((s) => pointA(f.courbe, s))]));
  const noms: Nom[] = [];
  for (const groupe of groupesDe(actuelles)) {
    const f = groupe[0]!;
    const texte = nomDe(f.type, f.cases);
    const demi = mesure(texte) / 2 + 2;
    let meilleur: { cout: number; boite: Boite } | null = null;
    const essayer = ([x, y]: Point, prix: number) => {
      const boite = { x0: x - demi, y0: y - NOM_HAUT / 2, x1: x + demi, y1: y + NOM_HAUT / 2 };
      if (boite.x0 < GAUCHE || boite.x1 > MEMOIRE_X - 2 || boite.y0 < HAUT || boite.y1 > bas) return;
      if (interdites.some((b) => touche(b, boite, 1)) || noms.some((b) => touche(b, boite, 2))) return;
      let cout = prix;
      for (const [g, points] of traits) {
        if (traverse(points, boite)) cout += groupe.includes(g) ? 12 : 14;
      }
      if (!meilleur || cout < meilleur.cout) meilleur = { cout, boite };
    };
    for (const a of groupe) {
      for (const s of [0.5, 0.42, 0.58, 0.34, 0.66, 0.26, 0.74]) {
        const [x, y] = pointA(a.courbe, s);
        const [p, q] = [pointA(a.courbe, s - 0.02), pointA(a.courbe, s + 0.02)];
        const l = Math.hypot(q[0] - p[0], q[1] - p[1]);
        const [nx, ny] = [(q[1] - p[1]) / l, (p[0] - q[0]) / l];
        const appui = Math.abs(nx) * demi + (Math.abs(ny) * NOM_HAUT) / 2;
        const loin = 20 * Math.abs(s - 0.5);
        essayer([x, y], loin);
        for (const ecart of [4, 9, 15, 24, 36, 50, 70]) {
          for (const cote of [1, -1]) {
            const d = cote * (appui + ecart);
            essayer([x + nx * d, y + ny * d], loin + 0.45 * ecart);
          }
        }
      }
    }
    if (meilleur) noms.push({ ...(meilleur as { boite: Boite }).boite, texte, type: f.type, n: groupe.flatMap((a) => a.n) });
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
