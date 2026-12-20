import assert from "node:assert/strict";
import test from "node:test";
import { loadTrace } from "../src/data/index.ts";
import { silencesOf, stepsOf } from "../src/engine/steps.ts";
import { duree, instant } from "../src/layout/format.ts";
import { flechesDe, nomDe } from "../src/layout/labels.ts";
import { caseX, CASE_LARGEUR, DROITE, rangs, suites } from "../src/layout/rows.ts";
import { scenesDe } from "../src/layout/scene.ts";
import { bandeDe, BARRE_X, barreDe } from "../src/layout/time.ts";

const trace = loadTrace();
const pas = stepsOf(trace);
const instants = [0, ...pas.map((p) => p.t), trace.end];

test("le temps avance toujours vers la droite, dans le diagramme et dans la barre", () => {
  const barre = barreDe(trace);
  for (const x of [bandeDe(trace).x, barre.x]) {
    for (let i = 1; i < instants.length; i++) {
      const [a, b] = [instants[i - 1]!, instants[i]!];
      assert.ok(x(a) < x((a + b) / 2) && x((a + b) / 2) < x(b), `${a} à ${b}`);
    }
  }
  assert.equal(barre.x(0), BARRE_X);
  assert.ok(Math.abs(barre.x(trace.end) - DROITE) < 1e-6);
});

test("la barre a 9 chapitres, 117 traits et 11 silences", () => {
  const barre = barreDe(trace);
  assert.equal(barre.chapitres.length, 9);
  assert.equal(barre.traits.length, 117);
  assert.equal(barre.segments.filter((s) => s.silence).length, 11);
  assert.equal(barre.traits.reduce((n, r) => n + r.nombre, 0), 168);
});

test("les flèches représentent les 168 messages, dont deux perdus", () => {
  const f = flechesDe(trace, rangs(630), bandeDe(trace));
  assert.equal(f.reduce((n, a) => n + a.cases.length, 0), 168);
  assert.equal(f.filter((a) => a.ignored).length, 2);
  for (const a of f) assert.ok(a.x1 > a.x0 && a.y0 !== a.y1);
});

test("la scène est le dernier pas, ou le silence en cours", () => {
  const scene = scenesDe(trace);
  for (const p of pas) {
    assert.deepEqual(scene(p.t).pas, p);
    assert.equal(scene(p.t).silence, null);
  }
  for (const s of silencesOf(trace)) assert.deepEqual(scene((s.from + s.to) / 2).silence, s);
  assert.equal(scene(0).pas, null);
  assert.ok(scene(trace.end).silence);
  // En route, la page décrit encore le pas précédent, et le même objet évite de redessiner la mémoire.
  assert.equal(scene(30575), scene(30550));
  assert.deepEqual(scene(75100).changees, [{ module: "N4", cases: [16, 17, 18, 19] }]);
  assert.deepEqual(scene(85050).cases, [17]);
});

test("les colonnes tiennent dans la page, sans se toucher", () => {
  for (let c = 1; c < 24; c++) assert.ok(caseX(c) - caseX(c - 1) > CASE_LARGEUR);
  assert.ok(caseX(23) + CASE_LARGEUR / 2 <= DROITE);
});

test("noms et nombres écrits à la française", () => {
  assert.deepEqual(suites([19, 16, 17, 18, 20, 3]), [[3, 3], [16, 20]]);
  assert.equal(nomDe("INVALIDATE", [16, 17, 18, 19]), "INVALIDATE(16..19)");
  assert.equal(nomDe("PING", [-1]), "PING");
  assert.equal(instant(30600), "30,600");
  assert.equal(instant(87350, 2), "87,35");
  assert.equal(duree(19250), "19,25\u00A0s");
  assert.equal(duree(6000), "6\u00A0s");
});

test("la barre retrouve l'instant sous la poignée, et se pose sur les pas", () => {
  const barre = barreDe(trace);
  for (const t of instants) assert.equal(barre.t(barre.x(t)), t);
  assert.equal(barre.t(barre.x(30600) + 2), 30600);
  for (const s of silencesOf(trace)) {
    const milieu = (s.from + s.to) / 2;
    assert.ok(Math.abs(barre.t(barre.x(milieu)) - milieu) <= 1);
  }
  assert.equal(barre.t(-50), 0);
  assert.equal(barre.t(5000), trace.end);
});
