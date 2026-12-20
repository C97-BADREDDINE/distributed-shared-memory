import { splitKey } from "./trace.ts";
import { CASES, MODULES, NODES } from "./types.ts";
import type { CaseState, ModuleId, NodeId, NodeState, SimState, Trace } from "./types.ts";

/** Nombre d'événements qui ont eu lieu à l'instant t, compris. */
export function eventsUpTo(trace: Trace, t: number): number {
  let bas = 0;
  let haut = trace.events.length;
  while (bas < haut) {
    const milieu = (bas + haut) >> 1;
    if (trace.events[milieu]!.t <= t) bas = milieu + 1;
    else haut = milieu;
  }
  return bas;
}

/** État complet à l'instant t. Rien n'est gardé entre deux appels : reculer est le même calcul qu'avancer. */
export function stateAt(trace: Trace, t: number): SimState {
  return stateAfter(trace, eventsUpTo(trace, t));
}

/** État après les n premiers événements. Plusieurs événements peuvent avoir le même instant. */
export function stateAfter(trace: Trace, n: number): SimState {
  const s = vide();
  for (const m of MODULES) appliquer(s, m, trace.initial[m]);
  for (const e of trace.events.slice(0, n)) appliquer(s, e.at, e.changes);
  return s;
}

function parNoeud<T>(valeur: () => T): Record<NodeId, T> {
  return Object.fromEntries(NODES.map((n) => [n, valeur()])) as Record<NodeId, T>;
}

function vide(): SimState {
  return {
    server: { annuaire: [], nodeAlive: parNoeud(() => true), pongReceived: parNoeud(() => false) },
    nodes: parNoeud<NodeState>(() => ({
      isCrashed: false,
      currentOp: null,
      // Remplies aussitôt par l'état initial de la trace.
      cases: Array.from({ length: CASES }, () => ({}) as CaseState),
    })),
  };
}

// Les valeurs ont été vérifiées par parseTrace. Elles sont copiées :
// modifier un état rendu ne peut pas abîmer la trace.
function appliquer(s: SimState, m: ModuleId, changements: Record<string, unknown>) {
  for (const [cle, brut] of Object.entries(changements)) {
    const [nom, i] = splitKey(cle);
    const valeur = copie(brut);
    if (m === "S") {
      if (nom === "annuaire") s.server.annuaire[i!] = valeur as [number, number];
      else s.server[nom as "nodeAlive" | "pongReceived"][`N${i}` as NodeId] = valeur as boolean;
    } else {
      const cible: object = i === null ? s.nodes[m] : s.nodes[m].cases[i]!;
      (cible as Record<string, unknown>)[nom] = valeur;
    }
  }
}

function copie(v: unknown): unknown {
  if (Array.isArray(v)) return v.map(copie);
  if (typeof v === "object" && v !== null) {
    return Object.fromEntries(Object.entries(v).map(([c, x]) => [c, copie(x)]));
  }
  return v;
}
