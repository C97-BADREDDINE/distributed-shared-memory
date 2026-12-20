// Contrôles d'une trace après chaque événement. Chacun rend la liste de ses écarts :
// vide pour la bonne trace, non vide pour une trace abîmée exprès.
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { isDeepStrictEqual } from "node:util";
import { stateAfter } from "../src/engine/state.ts";
import { CASES, NODES } from "../src/engine/types.ts";
import type { NodeId, SimState, Trace } from "../src/engine/types.ts";
import { parseElog } from "../tools/elog.ts";
import type { RecordedEvent } from "../tools/elog.ts";
import { ENREGISTREMENT } from "../tools/elog2trace.ts";
import { numero, ReferenceModel } from "./reference-model.ts";

export const journal = parseElog(readFileSync(join(ENREGISTREMENT, "General-#0.elog"), "utf8"));
/** Deuxième sortie du programme, dans un autre format : elle ne passe pas par parseElog. */
export const console_ = readFileSync(join(ENREGISTREMENT, "console.txt"), "utf8");

const trie = (l: unknown[]) => l.map((x) => JSON.stringify(x)).sort();

/** Chaque événement de la trace est celui de l'enregistrement. */
export function ecartsEvenements(trace: Trace): string[] {
  const ecarts: string[] = [];
  if (trace.events.length !== journal.length - 1) ecarts.push("nombre d'événements");
  trace.events.forEach((e, i) => {
    const r = journal[i + 1];
    const m = r?.received;
    const attendu = r && {
      n: r.n, t: r.t, at: r.at, type: m?.type, cause: r.cause || null, log: r.log,
      ...(m?.network ? { src: m.src, dst: m.dst, sent: journal[r.cause]!.t, fields: m.fields } : {}),
    };
    const lu = {
      n: e.n, t: e.t, at: e.at, type: e.type, cause: e.cause, log: e.log,
      ...(e.kind === "message" ? { src: e.src, dst: e.at, sent: e.sent, fields: e.fields } : {}),
    };
    if (!isDeepStrictEqual(lu, attendu)) ecarts.push(`événement ${e.n}`);
  });
  return ecarts;
}

/** En-têtes et lignes de la console, lus séparément. */
export function ecartsConsole(trace: Trace): string[] {
  const blocs = console_.split(/^\*\* Event #/m).slice(1);
  const ecarts: string[] = [];
  // Le dernier en-tête est l'arrêt d'OMNeT++ à 120 s : ce n'est pas un événement du protocole.
  if (!/^\d+ {2}t=120 {2}on endsimulation /.test(blocs.pop() ?? "")) ecarts.push("fin de simulation");
  if (blocs.length !== trace.events.length) ecarts.push("nombre d'en-têtes");
  blocs.forEach((bloc, i) => {
    const e = trace.events[i];
    const m = /^(\d+) {2}t=(\S+) {2}on (\S+) \(\S+\) {2}in DSMNetwork\.(?:noeud\[(\d)\]|serveur)/.exec(bloc);
    const fin = bloc.split("=== [Serveur] Etat final")[0]!;
    const lignes = [...fin.matchAll(/^\[INFO\]\t(\[.*)$/gm)].map((x) => x[1]!.trimEnd());
    const lu = m && [Number(m[1]), Math.round(Number(m[2]) * 1000), m[3], m[4] ? `N${Number(m[4]) + 1}` : "S", lignes];
    if (!e || !isDeepStrictEqual(lu, [e.n, e.t, e.type, e.at, e.log])) ecarts.push(`en-tête ${i + 1}`);
  });
  return ecarts;
}

/** L'état du moteur est celui des gestionnaires réécrits, après chaque événement. */
export function ecartsEtats(trace: Trace): string[] {
  const modele = new ReferenceModel(journal[0]!);
  const ecarts: string[] = [];
  for (const r of journal) {
    if (r.n > 0) modele.handle(r);
    if (!isDeepStrictEqual(stateAfter(trace, r.n), modele.snapshot())) ecarts.push(`état après ${r.n}`);
  }
  return ecarts;
}

/** Les gestionnaires réécrits prédisent chaque message vraiment envoyé. */
export function ecartsEnvois(): { ecarts: string[]; envois: number } {
  const modele = new ReferenceModel(journal[0]!);
  const ecarts: string[] = [];
  let envois = 0;
  for (const r of journal.slice(1)) {
    const reels = r.sends.filter((s) => s.network).map(({ type, src, dst, fields }) => ({ type, src, dst, fields }));
    envois += reels.length;
    if (!isDeepStrictEqual(trie(modele.handle(r)), trie(reels))) ecarts.push(`envois de ${r.n}`);
  }
  return { ecarts, envois };
}

/** Valeurs lisibles dans une ligne affichée ou un message envoyé, comparées à l'état au même instant. */
export function ecartsVisibles(trace: Trace): { ecarts: string[]; lues: number } {
  const ecarts: string[] = [];
  let lues = 0;
  for (const r of journal.slice(1)) {
    const s = stateAfter(trace, r.n);
    const verifier = (quoi: string, lu: unknown, attendu: unknown) => {
      lues++;
      if (!isDeepStrictEqual(lu, attendu)) ecarts.push(`${r.n} ${quoi}`);
    };
    for (const ligne of r.log) lireLigne(ligne, r, s, verifier);
    for (const { type, network, fields: f, dst } of r.sends) {
      if (!network || !f) continue;
      const c = f.index;
      if (r.at === "S") {
        if (c >= 0) verifier("annuaire", s.server.annuaire[c], [f.ownerId, f.epoch]);
        continue;
      }
      const n = s.nodes[r.at];
      if (["READ_REPLY", "MIGRATE", "REPLICA", "WRITE_ACK"].includes(type)) verifier("data", n.cases[c]!.data, f.value);
      if (["READ_REPLY", "REDIRECT", "INVALIDATE", "MIGRATE_ACK", "DIR_UPDATE"].includes(type)) {
        // La réponse à la cinquième lecture part juste avant que l'époque augmente.
        const migre = type === "READ_REPLY" && n.cases[c]!.state === "MIGRATING" ? 1 : 0;
        verifier("epoch", n.cases[c]!.epoch - migre, f.epoch);
      }
      if (type === "REDIRECT" || type === "DIR_UPDATE") verifier("redirectTarget", n.cases[c]!.redirectTarget, f.ownerId);
      if (type === "READ_REQ" || type === "WRITE_REQ") {
        verifier("currentOp", n.currentOp, [type === "WRITE_REQ", c, "WAIT_DATA", numero(dst), f.ttl]);
      }
      if (type === "DIR_REQ" && f.reqId !== -1) verifier("phase", n.currentOp?.slice(1, 3), [c, "WAIT_DIR"]);
      if (type === "INVALIDATE") verifier("ACK attendu", n.cases[c]!.pendingWrites?.remainingAcks.includes(numero(dst)), true);
    }
  }
  return { ecarts, lues };
}

function lireLigne(
  ligne: string,
  r: RecordedEvent,
  s: SimState,
  verifier: (quoi: string, lu: unknown, attendu: unknown) => void,
) {
  const lire = (motif: RegExp) => motif.exec(ligne)?.slice(1).map(Number);
  let m: number[] | undefined;
  if (r.at === "S") {
    if ((m = lire(/case (\d+) -> N(\d) \(epoch=(\d+)\)/))) verifier("annuaire", s.server.annuaire[m[0]!], [m[1], m[2]]);
    if ((m = lire(/PONG recu de N(\d)/))) verifier("pong", s.server.pongReceived[`N${m[0]}` as NodeId], true);
    if ((m = lire(/PING_TIMEOUT : N(\d)/))) verifier("alive", s.server.nodeAlive[`N${m[0]}` as NodeId], false);
    return;
  }
  const n = s.nodes[r.at];
  const c = lire(/case (\d+)/)?.[0];
  const k = n.cases[c ?? 0]!;
  if ((m = lire(/val=(\d+)/))) verifier("val", k.data, m[0]);
  if ((m = lire(/epoch=(\d+)/)) && !ligne.includes("tHint")) verifier("epoch", k.epoch, m[0]);
  if ((m = lire(/par N(\d) .*\(consec=(\d)/))) verifier("consec", k.consec, [m[0], m[1]]);
  if ((m = lire(/MIGRATION case \d+ vers N(\d)/))) verifier("migration", [k.state, k.redirectTarget], ["MIGRATING", m[0]]);
  if ((m = lire(/cloturee .*proprio N(\d)/))) verifier("clôture", [k.state, k.redirectTarget], ["VALID_CACHE", m[0]]);
  if (/MIGRATE recu|PROMOTION terminee/.test(ligne)) verifier("propriétaire", k.state, "OWNER");
  if (/invalidation conservatrice|invalidation en cours/.test(ligne)) verifier("attente", k.state, "PENDING_INVALIDATION");
  if (ligne.includes("INVALIDATE recu")) verifier("invalidée", k.state, "INVALID");
  if ((m = lire(/REDIRECT case \d+ vers N(\d)/))) verifier("redirectTarget", k.redirectTarget, m[0]);
  if ((m = lire(/suivi vers N(\d) \(TTL=(\d)/))) verifier("suivi", [k.ownerHint[0], n.currentOp?.[4]], [m[0], m[1]]);
  if ((m = lire(/tHint memorise : case \d+ -> N(\d) \(epoch=(\d)/))) verifier("indice", k.ownerHint, [m[0], m[1]]);
  if ((m = lire(/hint perime \(N(\d)\)/))) verifier("indice périmé", k.ownerHint[0], m[0]);
  if ((m = lire(/WRITE case \d+ = (\d+) par N(\d)/))) {
    verifier("écriture", [k.pendingWrites?.newValue, k.pendingWrites?.requesterId], [m[0], m[1]]);
  }
  if ((m = lire(/(?:WRITE direct|LOCAL_READ|CACHE_HIT).*= (\d+)$|WRITE_ACK envoye .*= (\d+)$/))) {
    verifier("valeur", k.data, m.find((x) => !Number.isNaN(x)));
  }
  if ((m = lire(/somme\(0\.\.22\) = (\d+)/))) verifier("somme", n.d1Sum, m[0]);
  if (ligne.includes("CRASH INJECTE")) verifier("panne", n.isCrashed, true);
}

// ---- Invariants du protocole

/** Périodes normales sans propriétaire OWNER vivant (validation.md). */
export const SANS_PROPRIETAIRE = [
  { cases: [20], de: 30550, a: 30600 },
  { cases: [16, 17, 18, 19], de: 60000, a: 75150 },
  { cases: [17], de: 87250, a: 87350 },
];
const pendant = (c: number, t: number) =>
  SANS_PROPRIETAIRE.some((p) => p.cases.includes(c) && p.de <= t && t <= p.a);

export function ecartsInvariants(trace: Trace): string[] {
  const ecarts: string[] = [];
  let avant: SimState | null = null;
  for (let n = 0; n <= trace.events.length; n++) {
    const s = stateAfter(trace, n);
    const t = trace.events[n - 1]?.t ?? 0;
    const vivants = NODES.filter((m) => !s.nodes[m].isCrashed);
    const faute = (quoi: string, c: number) => ecarts.push(`après ${n}, case ${c} : ${quoi}`);
    for (let c = 0; c < CASES; c++) {
      const dans = (m: NodeId) => s.nodes[m].cases[c]!;
      const owners = vivants.filter((m) => dans(m).state === "OWNER");
      const enCours = vivants.filter((m) => ["MIGRATING", "PENDING_INVALIDATION"].includes(dans(m).state));
      if (owners.length > 1) faute("deux propriétaires vivants", c);
      if (owners.length === 0 && !pendant(c, t)) faute("aucun propriétaire", c);

      const responsable = owners[0] ?? enCours[0];
      const [inscrit, epoque] = s.server.annuaire[c]!;
      if (responsable) {
        const r = dans(responsable);
        for (const m of vivants.filter((x) => dans(x).state === "VALID_CACHE")) {
          if (dans(m).data !== r.data) faute(`copie de ${m} différente`, c);
          // N6 ne connaît pas le copyset de N5 : il invalide partout, par précaution.
          const reprise = c >= 16 && c <= 19 && t >= 75050 && t <= 75100;
          if (!r.copyset.includes(numero(m)) && !reprise) faute(`copie de ${m} hors du copyset`, c);
        }
        if (epoque > r.epoch) faute("annuaire en avance", c);
        const misAJour = c === 20 && t >= 30600 && t < 30700;
        if (inscrit !== numero(responsable) && !misAJour) faute("annuaire faux", c);
      }
      for (const m of NODES) {
        const { consec, epoch, state, waitQueue } = dans(m);
        if (state === "OWNER" && consec[1] >= trace.params.K!) faute(`${m} aurait dû migrer la case`, c);
        if (avant && epoch < avant.nodes[m].cases[c]!.epoch) faute(`l'époque de ${m} recule`, c);
        if (waitQueue !== 0) faute(`requête en attente chez ${m}`, c);
      }
      if (avant && epoque < avant.server.annuaire[c]![1]) faute("l'époque de l'annuaire recule", c);
    }
    avant = s;
  }
  return ecarts;
}
