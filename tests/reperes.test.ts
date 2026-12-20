import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import test from "node:test";
import { captions, loadTrace } from "../src/data/index.ts";
import { MESSAGES, QUESTIONS, REGLES_CITEES, SCENARIO } from "../src/data/reperes.ts";
import { stateAt } from "../src/engine/state.ts";
import { stepsOf } from "../src/engine/steps.ts";
import { MODULES, NODES } from "../src/engine/types.ts";
import { etiquettesDe, liensDe, messagesDe, PLACES } from "../src/layout/reperes.ts";
import { boiteDe } from "../src/layout/rows.ts";

const trace = loadTrace();
const fin = stateAt(trace, trace.end);
const instants = stepsOf(trace).map((p) => p.t);

test("les résultats du scénario sont ceux de la trace", () => {
  const dit = (i: number) => `${SCENARIO[i]!.evenement} ; ${SCENARIO[i]!.resultat}`;
  const recus = (type: string) => trace.events.filter((e) => e.type === type).length;
  assert.match(dit(1), /1185/);
  assert.equal(stateAt(trace, 14000).nodes.N6.cases[23]!.data, 1185);
  assert.match(dit(2), /N6 et N5 \(epoch 0\)/);
  assert.deepEqual(stateAt(trace, 20100).nodes.N1.cases[20]!.ownerHint, [6, 0]);
  assert.deepEqual(stateAt(trace, 20100).nodes.N2.cases[17]!.ownerHint, [5, 0]);
  assert.match(dit(3), /1\/5 à 5\/5.*case 20 vers N3 \(epoch 1\)/);
  assert.deepEqual(stateAt(trace, 30750).server.annuaire[20], [3, 1]);
  assert.equal(recus("REDIRECT"), 1);
  assert.match(dit(6), /5 PONG/);
  assert.equal(recus("PONG"), 5);
  assert.deepEqual(stateAt(trace, 75000).server.annuaire.slice(16, 20), Array(4).fill([6, 1]));
  assert.match(dit(7), /lecture 87, écriture 97/);
  assert.equal(stateAt(trace, 85000).nodes.N6.cases[17]!.replicaData, 87);
  assert.equal(fin.nodes.N6.cases[17]!.data, 97);
  // Annuaire et propriétaires cohérents : chaque case a un seul propriétaire vivant, celui de l'annuaire.
  fin.server.annuaire.forEach(([n], c) => {
    const proprietaires = NODES.filter((m) => !fin.nodes[m].isCrashed && fin.nodes[m].cases[c]!.state === "OWNER");
    assert.deepEqual(proprietaires, [`N${n}`]);
  });
  for (const { liens } of SCENARIO) for (const [t] of liens) assert.ok(t === 0 || t === trace.end || instants.includes(t));
});

test("les cas annoncés comme absents de la simulation le sont", () => {
  for (const t of instants) {
    const { nodes } = stateAt(trace, t);
    for (const n of NODES) {
      nodes[n].cases.forEach((k) => {
        assert.equal(k.waitQueue, 0);
        // La seule écriture qui attend un accusé, en dTest, n'invalide que la copie de son demandeur.
        const p = k.pendingWrites;
        if (p && p.requesterId > 0) assert.deepEqual(p.remainingAcks.filter((x) => x !== p.requesterId), []);
      });
    }
  }
  for (const e of trace.events) {
    if (e.kind !== "message") continue;
    if (e.type === "REPLICA") assert.equal(e.t, 150);
    if (e.type === "READ_REQ") assert.ok(e.fields.ttl > 0);
  }
  assert.ok(!trace.events.some((e) => /invalidateTimeout/i.test(e.type)));
});

test("le tableau des messages : numéros croissants, champs du tableau 6 du rapport", () => {
  const lignes = messagesDe(trace);
  const numeros = lignes.map((l) => MESSAGES[l.type][0]);
  assert.deepEqual(numeros, [1, 2, 3, 4, 10, 11, 12, 13, 20, 21, 30, 31, 32, 40, 41, 42, 50, 51]);
  assert.deepEqual(lignes.map((l) => l.champs), [
    "index, reqId", "index, ownerId, epoch", "index, ownerId, epoch", "index, ownerId, epoch",
    "index, reqId, ttl", "index, value, epoch", "index, value, reqId", "index, value, reqId",
    "index, epoch", "index", "index, value, epoch, copyset", "index, epoch", "index, ownerId, epoch",
    "index, value, epoch", "index", "index, ownerId, epoch", "—", "—",
  ]);
});

test("chaque lien d'une règle mène à un moment où elle s'applique", () => {
  const debuts = new Map(captions.chapters.map((c) => [c.name, trace.chapters.find((x) => x.id === c.id)!]));
  for (const { regle, moments } of REGLES_CITEES) {
    for (const [nom, t] of moments) {
      const c = debuts.get(nom)!;
      assert.ok(c.from <= t && t <= c.to, `${nom}, ${t}`);
      // Au début de d1, la règle 1 s'applique au message suivant.
      const pas = captions.steps.find((s) => (t === 10000 ? s.t > t : s.t === t))!;
      assert.equal(pas.why, regle, `${nom}, ${t}`);
    }
  }
  for (const [nom, t] of QUESTIONS.flatMap((q) => q.moments)) {
    assert.ok(debuts.get(nom)!.from <= t && t <= debuts.get(nom)!.to && instants.includes(t));
  }
});

test("réseau : les nombres ne touchent ni les modules ni les autres nombres", () => {
  const liens = liensDe(trace);
  assert.equal(liens.length, 21);
  const boites = [
    ...[...etiquettesDe(liens)].map(([l, e]) => ({ nom: `${l.a}${l.b}`, x: e.x, y: e.y, l: e.l, h: e.h })),
    ...MODULES.map((m) => ({ nom: m, x: PLACES[m][0], y: PLACES[m][1], l: boiteDe(m)[0] / 2, h: boiteDe(m)[1] / 2 })),
  ];
  assert.equal(boites.length, 17 + 7);
  boites.forEach((a, i) => {
    for (const b of boites.slice(i + 1)) {
      assert.ok(Math.abs(a.x - b.x) >= a.l + b.l || Math.abs(a.y - b.y) >= a.h + b.h, `${a.nom} touche ${b.nom}`);
    }
  });
});

test("sans JavaScript, la page donne le même tableau 7", () => {
  const html = readFileSync(join(import.meta.dirname, "..", "index.html"), "utf8");
  const lignes = [...html.matchAll(/<tr><td.*<\/tr>/g)].map((l) => [...l[0].matchAll(/<td[^>]*>(.*?)<\/td>/g)].map((c) => c[1]));
  assert.deepEqual(
    lignes,
    SCENARIO.map((s) => [s.liens.map(([, x]) => x).join(", "), s.evenement.replace("→", "vers"), s.resultat]),
  );
});
