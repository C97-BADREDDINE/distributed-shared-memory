// Ce que dit l'inspecteur. Les noms sont ceux du code C++, les valeurs celles du moteur.
import { MODULES, NODES } from "../engine/types.ts";
import type { MessageEvent, MessageFields, MessageType, ModuleId, NodeId, SimEvent, SimState, Trace } from "../engine/types.ts";
import { instant, nomModule } from "./format.ts";
import { nomDe } from "./labels.ts";
import { suites } from "./rows.ts";

export type Selection =
  | { genre: "cellule"; noeud: NodeId; c: number }
  | { genre: "noeud"; noeud: NodeId }
  | { genre: "serveur" }
  /** Un ou plusieurs événements de même type, par leurs numéros. */
  | { genre: "evenements"; n: number[] };

export interface Champ {
  nom: string;
  valeur: string;
}
export interface Description {
  titre: string;
  /** À côté du titre. */
  precision: string;
  champs: Champ[];
  /** Champs courts sur trois colonnes, ou un par ligne. */
  colonnes: 1 | 3;
  cause: { texte: string; t: number; n: number[] } | null;
  /** Lignes affichées par le programme. null quand la question ne se pose pas. */
  lignes: string[] | null;
}

const N = (n: number) => (n < 0 ? "aucun" : `N${n}`);
const noms = (n: readonly number[]) => (n.length ? n.map(N).join(", ") : "aucun");
/** "N1 à N4", ou "N1, N3" */
const listeCourte = (n: readonly number[]) =>
  suites(n).map(([a, b]) => (b - a > 1 ? `N${a} à N${b}` : noms(a === b ? [a] : [a, b]))).join(", ") || "aucun";
/** "16, 18, 19, 21 à 23" */
const plages = (c: readonly number[]) =>
  suites(c).flatMap(([a, b]) => (b - a > 1 ? [`${a} à ${b}`] : a === b ? [`${a}`] : [`${a}`, `${b}`])).join(", ");
const numeros = (n: readonly number[]) => `n° ${plages(n)}`;
const modules = (m: readonly ModuleId[]) => MODULES.filter((x) => m.includes(x)).map(nomModule).join(", ");

export function decrire(trace: Trace, etat: SimState, s: Selection): Description {
  const vide = { precision: "", cause: null, lignes: null };
  if (s.genre === "cellule") {
    const k = etat.nodes[s.noeud].cases[s.c]!;
    const p = k.pendingWrites;
    return {
      ...vide,
      titre: `${s.noeud}, case ${s.c}`,
      precision: `${k.state}, epoch ${k.epoch}`,
      colonnes: 3,
      champs: [
        { nom: "data", valeur: String(k.data) },
        { nom: "copyset", valeur: `{${k.copyset.map(N).join(", ")}}` },
        { nom: "consec", valeur: k.consec[0] < 0 ? "aucun" : `${k.consec[1]}/${trace.params.K} (${N(k.consec[0])})` },
        { nom: "ownerHint", valeur: k.ownerHint[0] < 0 ? "aucun" : `${N(k.ownerHint[0])}, epoch ${k.ownerHint[1]}` },
        { nom: "redirectTarget", valeur: N(k.redirectTarget) },
        { nom: "waitQueue", valeur: k.waitQueue ? String(k.waitQueue) : "vide" },
        { nom: "replicaData", valeur: k.replicaData === null ? "aucune" : String(k.replicaData) },
        {
          nom: "pendingWrites",
          valeur: p
            ? `${p.newValue}, ${p.requesterId < 0 ? "sans demandeur" : `pour ${N(p.requesterId)}`}, attend ${listeCourte(p.remainingAcks)}`
            : "aucune",
        },
      ],
    };
  }
  if (s.genre === "noeud") {
    const { isCrashed, cases, currentOp } = etat.nodes[s.noeud];
    const dans = (etat: string) => plages(cases.flatMap((k, c) => (k.state === etat ? [c] : [])));
    // Une case en cours de changement n'est ni tout à fait possédée, ni perdue.
    const enCours = ["PENDING_INVALIDATION", "MIGRATING"].filter(dans).map((x) => `${dans(x)} (${x})`).join(", ");
    return {
      ...vide,
      titre: s.noeud,
      precision: `isCrashed ${isCrashed ? "oui" : "non"}`,
      colonnes: 1,
      champs: [
        { nom: "possède", valeur: dans("OWNER") || "aucune" },
        ...(enCours ? [{ nom: "en cours", valeur: enCours }] : []),
        { nom: "copies valides", valeur: dans("VALID_CACHE") || "aucune" },
        {
          nom: "currentOp",
          valeur: currentOp
            ? `${currentOp[0] ? "écriture" : "lecture"} de la case ${currentOp[1]}, ${currentOp[2]}, demandée à ${currentOp[2] === "WAIT_DIR" ? "Serveur" : N(currentOp[3])}, ttl ${currentOp[4]}`
            : "aucune",
        },
      ],
    };
  }
  if (s.genre === "serveur") {
    const vrais = (r: Record<NodeId, boolean>) => NODES.filter((n) => r[n]).join(", ") || "aucun";
    return {
      ...vide,
      titre: "Serveur",
      colonnes: 1,
      champs: [
        { nom: "nodeAlive", valeur: vrais(etat.server.nodeAlive) },
        { nom: "pongReceived", valeur: vrais(etat.server.pongReceived) },
        { nom: "replicatedNode", valeur: `${N(trace.params.replicatedNode!)}, secouru par backupNode ${N(trace.params.backupNode!)}` },
      ],
    };
  }
  return decrireEvenements(trace, s.n);
}

/** Champs que le tableau 6 du rapport donne pour utiles. La case est déjà dans le titre. */
export const UTILES: Record<MessageType, (keyof MessageFields)[]> = {
  DIR_REQ: ["reqId"], DIR_REP: ["ownerId", "epoch"],
  DIR_UPDATE: ["ownerId", "epoch"], DIR_UPDATE_ACK: ["ownerId", "epoch"],
  READ_REQ: ["reqId", "ttl"], READ_REPLY: ["value", "epoch"],
  WRITE_REQ: ["value", "reqId"], WRITE_ACK: ["value", "reqId"],
  INVALIDATE: ["epoch"], INVALIDATE_ACK: [],
  MIGRATE: ["value", "epoch", "copyset"], MIGRATE_ACK: ["epoch"], REDIRECT: ["ownerId", "epoch"],
  REPLICA: ["value", "epoch"], REPLICA_ACK: [], OWNER_CHANGE: ["ownerId", "epoch"],
  PING: [], PONG: [],
};
function valeurDe(m: MessageEvent, champ: keyof MessageFields): string {
  const v = m.fields[champ];
  if (Array.isArray(v)) return `{${v.map(N).join(", ")}}`;
  if (champ === "ownerId") return N(v);
  // tHint interroge l'annuaire sans numéro de requête.
  return champ === "reqId" && v < 0 ? "aucun" : String(v);
}

const nomDesEvenements = (g: readonly SimEvent[]) => {
  const e = g[0]!;
  return e.kind === "message" ? nomDe(e.type, g.map((x) => (x as MessageEvent).fields.index)) : e.type;
};

function decrireEvenements(trace: Trace, n: readonly number[]): Description {
  const g = n.map((x) => trace.events[x - 1]!);
  const e = g[0]!;
  const messages = g.filter((x) => x.kind === "message");
  const champs: Champ[] =
    e.kind === "message"
      ? [
          { nom: "envoyé", valeur: `${instant(e.sent)} s` },
          { nom: "reçu", valeur: `${instant(e.t)} s${e.ignored && g.length === 1 ? ", ignoré" : ""}` },
          ...UTILES[e.type].map((champ) => ({
            nom: champ as string,
            valeur: [...new Set(messages.map((m) => valeurDe(m, champ)))].join(", "),
          })),
        ]
      : [
          { nom: "instant", valeur: `${instant(e.t)} s` },
          { nom: "module", valeur: modules(g.map((x) => x.at)) },
        ];
  const causes = [...new Set(g.flatMap((x) => (x.cause === null ? [] : [x.cause])))];
  const c = causes.map((x) => trace.events[x - 1]!);
  // Qui a émis la cause : son émetteur pour un message, son module pour un temporisateur.
  const par = c.map((x) => (x.kind === "message" ? x.src : x.at));
  return {
    titre: nomDesEvenements(g),
    precision: numeros(n),
    colonnes: 3,
    champs,
    cause: c.length
      ? { texte: `${nomDesEvenements(c)} ${par[0] === "S" ? "du" : "de"} ${modules(par)}, ${numeros(causes)}`, t: c[0]!.t, n: causes }
      : null,
    lignes: g.flatMap((x) => x.log),
  };
}
