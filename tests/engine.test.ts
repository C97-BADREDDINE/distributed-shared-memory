import assert from "node:assert/strict";
import test from "node:test";
import { captions, loadTrace } from "../src/data/index.ts";
import { stateAfter, stateAt } from "../src/engine/state.ts";
import { inFlight, silencesOf, stepsOf } from "../src/engine/steps.ts";
import { buildTimeline, positionAt, timeAt } from "../src/engine/timeline.ts";
import { parseTrace, TraceError } from "../src/engine/trace.ts";
import { NODES } from "../src/engine/types.ts";
import { console_ } from "./checks.ts";

const trace = loadTrace();
const fin = stateAt(trace, trace.end);

test("état final du rapport : 1185, case 20 chez N3, cases 16 à 19 chez N6, case 17 = 97, N5 seul en panne", () => {
  assert.equal(fin.nodes.N4.d1Sum, 1185);
  assert.equal(fin.nodes.N6.cases[23]!.data, 1185);
  assert.deepEqual(fin.server.annuaire[20], [3, 1]);
  assert.deepEqual([fin.nodes.N3.cases[20]!.state, fin.nodes.N3.cases[20]!.epoch], ["OWNER", 1]);
  for (const c of [16, 17, 18, 19]) {
    assert.deepEqual(fin.server.annuaire[c], [6, 1]);
    assert.deepEqual([fin.nodes.N6.cases[c]!.state, fin.nodes.N6.cases[c]!.epoch], ["OWNER", 1]);
  }
  assert.equal(fin.nodes.N6.cases[17]!.data, 97);
  assert.deepEqual(NODES.filter((n) => fin.nodes[n].isCrashed), ["N5"]);
});

test("état final affiché par le programme : annuaire, propriétaires, valeurs, époques", () => {
  const texte = console_.slice(console_.indexOf("=== [Serveur] Etat final"));
  const annuaire = [...texte.matchAll(/Case (\d+) -> N(\d) \(epoch=(\d+)\)/g)].map((m) => m.slice(1).map(Number));
  assert.deepEqual(annuaire, fin.server.annuaire.map(([o, e], c) => [c, o, e]));
  for (const n of NODES) {
    const bloc = texte.split(`=== [${n}] Etat final`)[1]!.split("===")[1]!;
    assert.equal(/crashed=OUI/.test(texte.split(`=== [${n}] Etat final`)[1]!.slice(0, 20)), fin.nodes[n].isCrashed);
    const affiches = [...bloc.matchAll(/OWNER case (\d+) = (\d+) \(epoch=(\d+)\)/g)].map((m) => m.slice(1).map(Number));
    const calcules = fin.nodes[n].cases.flatMap((k, c) => (k.state === "OWNER" ? [[c, k.data, k.epoch]] : []));
    assert.deepEqual(affiches, calcules, n);
  }
});

test("stateAt ne dépend pas de ce qui a été demandé avant", () => {
  const instants = [...stepsOf(trace).map((p) => p.t), 0, 30575, 65000, 120000];
  const seuls = new Map(instants.map((t) => [t, JSON.stringify(stateAt(trace, t))]));
  // Ordre mélangé, toujours le même d'un essai à l'autre.
  const melange = instants.map((t, i) => [(i * 7919) % 131, t] as const).sort((a, b) => a[0] - b[0]);
  for (const [, t] of melange) assert.equal(JSON.stringify(stateAt(trace, t)), seuls.get(t));
  for (const t of instants.toReversed()) assert.equal(JSON.stringify(stateAt(trace, t)), seuls.get(t));
});

test("modifier un état rendu n'abîme pas la trace", () => {
  const s = stateAt(trace, 30600);
  const avant = JSON.stringify(s);
  s.nodes.N3.cases[20]!.copyset.push(99);
  s.server.annuaire[0]![0] = 99;
  assert.equal(JSON.stringify(stateAt(trace, 30600)), avant);
});

test("entre deux pas, l'état est celui du pas précédent", () => {
  assert.deepEqual(stateAt(trace, 30599.9), stateAt(trace, 30550));
  assert.deepEqual(stateAt(trace, 0), stateAfter(trace, 0));
});

test("127 pas et 11 silences, chacun avec sa phrase", () => {
  const pas = stepsOf(trace);
  assert.equal(pas.length, 127);
  assert.deepEqual(captions.steps.map((p) => p.t), pas.map((p) => p.t));
  assert.equal(silencesOf(trace).length, 11);
  assert.deepEqual(captions.silences.map(({ from, to }) => ({ from, to })), silencesOf(trace));
  for (const p of captions.steps) assert.ok(p.explanation in captions.explanations, p.explanation);
});

test("messages en route", () => {
  const types = (t: number) => inFlight(trace, t).map((x) => [x.message.type, x.progress]);
  assert.deepEqual(types(30575), [["READ_REPLY", 0.5], ["MIGRATE", 0.5]]);
  assert.deepEqual(types(30600), [["READ_REPLY", 1], ["MIGRATE", 1]]);
  assert.deepEqual(types(65000), []);
  // À mi-chemin de chaque trajet, tous les messages de la trace sont vus une fois.
  const milieux = new Set(trace.events.flatMap((e) => (e.kind === "message" ? [e.t - 25] : [])));
  assert.equal([...milieux].flatMap((t) => inFlight(trace, t)).length, 168);
});

test("la lecture complète dure 313,2 s à la vitesse ×1", () => {
  const ligne = buildTimeline(trace, captions);
  assert.equal(Math.round(ligne.total / 100) / 10, 313.2);
});

test("instant et position se correspondent dans les deux sens", () => {
  const ligne = buildTimeline(trace, captions);
  for (const t of [...ligne.stops, 30575, 5000, 12012.5, 100000]) {
    assert.ok(Math.abs(timeAt(ligne, positionAt(ligne, t)) - t) < 1e-6, String(t));
  }
  let avant = -1;
  for (let p = 0; p <= ligne.total; p += 37) {
    const t = timeAt(ligne, p);
    assert.ok(t >= avant, `le temps recule à ${p}`);
    avant = t;
  }
});

test("une trace invalide est refusée, avec le numéro du premier événement faux", () => {
  const abimer = (faire: (t: any) => void) => {
    const t = structuredClone(trace);
    faire(t);
    return () => parseTrace(t);
  };
  const refuse = (f: () => unknown, message: string) =>
    assert.throws(f, (e) => e instanceof TraceError && e.message.startsWith(message));
  refuse(() => parseTrace(null), "version de trace inconnue");
  refuse(() => parseTrace({ schema: "dsm-trace/2" }), "version de trace inconnue");
  refuse(abimer((t) => delete t.events), "trace incomplète");
  refuse(abimer((t) => (t.events[9].t = 5)), "événement 10 : instant invalide");
  refuse(abimer((t) => (t.events[10].type = "READ")), "événement 11 : type de message inconnu");
  refuse(abimer((t) => (t.events[10].cause = 5)), "événement 11 : ne part pas de sa cause");
  refuse(abimer((t) => (t.events[10].fields.ttl = "3")), "événement 11 : champs invalides");
  refuse(abimer((t) => (t.events[109].changes["state[20]"] = "PROPRIO")), "événement 110 : state[20] invalide");
  refuse(abimer((t) => (t.events[109].changes["data[24]"] = 1)), "événement 110 : data[24] invalide");
  refuse(abimer((t) => t.events.splice(20, 1)), "événement 21 : numéro inattendu");
  refuse(abimer((t) => (t.initial.N1["data[0]"] = null)), "état initial de N1 : data[0] invalide");
});
