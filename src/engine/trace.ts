import { CASES, MESSAGE_TYPES, MODULES, NODES, TIMER_TYPES } from "./types.ts";
import type { SimEvent, Trace } from "./types.ts";

/** Erreur lisible : la page affiche la cause au lieu d'une image incomplète. */
export class TraceError extends Error {}

const ensemble = (valeurs: readonly string[]) => new Set<unknown>(valeurs);
const messages = ensemble(MESSAGE_TYPES);
const timers = ensemble(TIMER_TYPES);
const modules = ensemble(MODULES);
const etats = ensemble(["OWNER", "VALID_CACHE", "INVALID", "PENDING_INVALIDATION", "MIGRATING"]);

type Test = (v: unknown) => boolean;
const entier: Test = (v) => Number.isInteger(v);
const entiers: Test = (v) => Array.isArray(v) && v.every(entier);
const paire: Test = (v) => Array.isArray(v) && v.length === 2 && v.every(entier);
const booleen: Test = (v) => typeof v === "boolean";
const objet = (v: unknown): v is Record<string, unknown> =>
  typeof v === "object" && v !== null && !Array.isArray(v);

// Forme de chaque variable. "case" : indice 0 à 23 ; "noeud" : 1 à 6 ; null : sans indice.
type Forme = [portee: "case" | "noeud" | null, valide: Test];
const deNoeud: Record<string, Forme> = {
  state: ["case", (v) => etats.has(v)],
  data: ["case", entier],
  epoch: ["case", entier],
  copyset: ["case", entiers],
  consec: ["case", paire],
  ownerHint: ["case", paire],
  redirectTarget: ["case", entier],
  replicaData: ["case", (v) => v === null || entier(v)],
  waitQueue: ["case", entier],
  pendingWrites: [
    "case",
    (v) => v === null || (objet(v) && entiers([v.requesterId, v.newValue]) && entiers(v.remainingAcks)),
  ],
  isCrashed: [null, booleen],
  d1Sum: [null, entier],
  currentOp: [
    null,
    (v) =>
      v === null ||
      (Array.isArray(v) && v.length === 5 && booleen(v[0]) && typeof v[2] === "string" && entiers([v[1], v[3], v[4]])),
  ],
};
const duServeur: Record<string, Forme> = {
  annuaire: ["case", paire],
  nodeAlive: ["noeud", booleen],
  pongReceived: ["noeud", booleen],
};

/** "state[20]" donne ["state", 20] ; "isCrashed" donne ["isCrashed", null]. */
export function splitKey(cle: string): [nom: string, indice: number | null] {
  const m = /^(\w+)(?:\[(\d+)\])?$/.exec(cle);
  return m ? [m[1]!, m[2] === undefined ? null : Number(m[2])] : [cle, null];
}

function variableValide(module: string, cle: string, valeur: unknown): boolean {
  const [nom, i] = splitKey(cle);
  const table = module === "S" ? duServeur : deNoeud;
  const forme = Object.hasOwn(table, nom) ? table[nom] : undefined;
  if (!forme) return false;
  const [portee, valide] = forme;
  const indiceOk =
    portee === null ? i === null : i !== null && (portee === "case" ? i < CASES : i >= 1 && i <= NODES.length);
  return indiceOk && valide(valeur);
}

/** Vérifie tout le fichier une fois, à l'ouverture : les types n'existent plus à l'exécution. */
export function parseTrace(brut: unknown): Trace {
  if (!objet(brut) || brut.schema !== "dsm-trace/1") throw new TraceError("version de trace inconnue");
  if (!objet(brut.initial) || !Array.isArray(brut.events) || !Array.isArray(brut.chapters) || !entier(brut.end)) {
    throw new TraceError("trace incomplète");
  }
  const trace = brut as unknown as Trace;
  for (const m of MODULES) {
    const initial: unknown = trace.initial[m];
    if (!objet(initial)) throw new TraceError(`état initial de ${m} absent`);
    for (const [cle, v] of Object.entries(initial)) {
      if (!variableValide(m, cle, v)) throw new TraceError(`état initial de ${m} : ${cle} invalide`);
    }
  }
  trace.events.forEach((e, i) => {
    const raison = erreur(e, i, trace);
    if (raison) throw new TraceError(`événement ${i + 1} : ${raison}`);
  });
  return trace;
}

function erreur(e: SimEvent, i: number, trace: Trace): string | null {
  if (!objet(e)) return "illisible";
  if (e.n !== i + 1) return "numéro inattendu";
  if (!entier(e.t) || e.t < (trace.events[i - 1]?.t ?? 0) || e.t > trace.end) return "instant invalide";
  if (!modules.has(e.at)) return "module inconnu";
  if (e.rule !== null && ![1, 2, 3, 4].includes(e.rule)) return "règle inconnue";
  if (!trace.chapters.some((c) => c.id === e.chapter && c.from <= e.t && e.t <= c.to)) return "chapitre invalide";
  if (!objet(e.changes) || !Array.isArray(e.log)) return "incomplet";
  const cause = e.cause === null ? undefined : trace.events[e.cause - 1];
  if (e.cause !== null && (!cause || e.cause >= e.n)) return "cause invalide";
  if (e.kind === "message") {
    if (!messages.has(e.type)) return "type de message inconnu";
    if (!modules.has(e.src) || e.src === e.at) return "émetteur invalide";
    if (e.t - e.sent !== trace.linkDelay) return "durée de trajet invalide";
    if (!cause || cause.at !== e.src || cause.t !== e.sent) return "ne part pas de sa cause";
    const f: unknown = e.fields;
    if (!objet(f) || !entiers([f.index, f.value, f.ownerId, f.epoch, f.reqId, f.ttl]) || !entiers(f.copyset)) {
      return "champs invalides";
    }
  } else if (e.kind === "timer") {
    if (!timers.has(e.type)) return "temporisateur inconnu";
  } else return "nature inconnue";
  for (const [cle, v] of Object.entries(e.changes)) {
    if (!variableValide(e.at, cle, v)) return `${cle} invalide`;
  }
  return null;
}
