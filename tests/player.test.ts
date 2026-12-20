import assert from "node:assert/strict";
import test from "node:test";
import { captions, loadTrace } from "../src/data/index.ts";
import { buildTimeline } from "../src/engine/timeline.ts";
import { createPlayer } from "../src/player/player.ts";
import type { Clock } from "../src/player/player.ts";

const trace = loadTrace();
const ligne = buildTimeline(trace, captions);

/** Horloge de test : le temps n'avance que quand on le demande. */
function fausseHorloge() {
  let maintenant = 0;
  let suite: (() => void) | null = null;
  const horloge: Clock = {
    now: () => maintenant,
    nextFrame(f) {
      assert.equal(suite, null, "deux images demandées en même temps");
      suite = f;
      return () => {
        suite = null;
      };
    },
  };
  return {
    horloge,
    active: () => suite !== null,
    avancer(ms: number, image = 16) {
      for (let reste = ms; reste > 0 && suite; reste -= image) {
        maintenant += Math.min(image, reste);
        const f: () => void = suite;
        suite = null;
        f();
      }
    },
  };
}
function nouveau() {
  const h = fausseHorloge();
  return { h, p: createPlayer(ligne, trace.chapters, h.horloge) };
}
const proche = (a: number, b: number, marge: number) => assert.ok(Math.abs(a - b) <= marge, `${a} au lieu de ${b}`);

test("au départ : 0 s, en pause, et rien ne bouge tout seul", () => {
  const { h, p } = nouveau();
  assert.deepEqual(p.getState(), { t: 0, phase: "silence", status: "paused", speed: 1 });
  assert.equal(h.active(), false);
});

for (const vitesse of [1, 4] as const) {
  test(`à la vitesse ×${vitesse}, tout se joue en ${Math.round(313.2 / vitesse)} s, et tous les pas passent`, () => {
    const { h, p } = nouveau();
    const vus = new Set<number>();
    p.subscribe(() => vus.add(p.getState().t));
    p.setSpeed(vitesse);
    p.play();
    let duree = 0;
    while (p.getState().status === "playing") {
      h.avancer(16);
      duree += 16;
      assert.ok(duree < 400_000);
    }
    proche(duree, ligne.total / vitesse, 32);
    assert.equal(p.getState().t, trace.end);
    // Chaque pas qui a un repos est montré exactement à son instant.
    for (const s of ligne.segments) if (s.kind === "rest") assert.ok(vus.has(s.from), String(s.from));
  });
}

test("la pause arrête un message à mi-chemin, et la lecture repart de là", () => {
  const { h, p } = nouveau();
  p.seek(30560);
  p.play();
  h.avancer(320);
  p.pause();
  const t = p.getState().t;
  proche(t, 30576, 0.01);
  h.avancer(5000);
  assert.equal(p.getState().t, t);
  assert.equal(h.active(), false);
  p.play();
  h.avancer(480);
  assert.equal(p.getState().t, 30600);
});

test("127 pas en avant, puis 127 en arrière, ramènent à 0 s", () => {
  const { h, p } = nouveau();
  for (const t of ligne.stops.slice(1, -1)) {
    p.stepForward();
    assert.equal(p.getState().status, "stepping");
    h.avancer(20_000);
    assert.deepEqual([p.getState().t, p.getState().status], [t, "paused"]);
  }
  assert.equal(p.getState().t, 87400);
  for (const t of ligne.stops.slice(0, -2).toReversed()) {
    p.stepBack();
    assert.equal(p.getState().t, t);
  }
  assert.equal(p.getState().t, 0);
  p.stepBack();
  assert.equal(p.getState().t, 0);
});

test("un pas dure une seconde, même dans les lectures identiques ; un deuxième appui va à sa fin", () => {
  const { h, p } = nouveau();
  for (const depart of [30550, 11000]) {
    p.seek(depart);
    p.stepForward();
    h.avancer(960);
    assert.equal(p.getState().status, "stepping");
    h.avancer(64);
    assert.deepEqual([p.getState().t, p.getState().status], [depart + 50, "paused"]);
  }
  p.seek(30550);
  p.stepForward();
  h.avancer(200);
  p.stepForward();
  assert.deepEqual([p.getState().t, p.getState().status], [30600, "paused"]);
});

test("reculer va droit au pas précédent, même depuis un message en route", () => {
  const { p } = nouveau();
  p.seek(30575);
  p.stepBack();
  assert.deepEqual([p.getState().t, p.getState().status], [30550, "paused"]);
});

test("chapitres : suivant et précédent", () => {
  const { p } = nouveau();
  const debuts = trace.chapters.map((c) => c.from);
  for (const t of debuts) {
    p.nextChapter();
    assert.equal(p.getState().t, t);
  }
  p.nextChapter();
  assert.equal(p.getState().t, trace.end);
  for (const t of [...debuts.toReversed(), 0]) {
    p.previousChapter();
    assert.equal(p.getState().t, t);
  }
});

test("aller à un instant pendant la lecture ne l'arrête pas", () => {
  const { h, p } = nouveau();
  p.play();
  p.seek(50000);
  assert.equal(p.getState().status, "playing");
  h.avancer(60_000);
  assert.ok(p.getState().t > 50200);
  p.seek(1e9);
  assert.deepEqual([p.getState().t, p.getState().status], [trace.end, "paused"]);
});

test("à la fin, la lecture recommence à 0 s", () => {
  const { h, p } = nouveau();
  p.seek(trace.end);
  p.stepForward();
  assert.equal(p.getState().t, trace.end);
  p.toggle();
  assert.deepEqual([p.getState().t, p.getState().status], [0, "playing"]);
  p.toggle();
  assert.equal(p.getState().status, "paused");
  assert.equal(h.active(), false);
});

test("après un onglet caché une minute, la lecture reprend sans saut", () => {
  const { h, p } = nouveau();
  p.seek(30550);
  p.stepForward();
  h.avancer(60_000, 60_000);
  proche(p.getState().t, 30562.5, 0.01);
});

test("l'état ne change d'objet que s'il change, et le désabonnement fonctionne", () => {
  const { p } = nouveau();
  assert.equal(p.getState(), p.getState());
  let appels = 0;
  const arreter = p.subscribe(() => appels++);
  p.seek(100);
  arreter();
  p.seek(200);
  assert.equal(appels, 1);
});

test("mouvement réduit : mêmes durées, mais seulement des pas complets", () => {
  const { h, p } = nouveau();
  const permis = new Set([...ligne.stops, ...ligne.segments.flatMap((s) => (s.kind === "silence" ? [(s.from + s.to) / 2] : []))]);
  p.setReducedMotion(true);
  p.subscribe(() => assert.ok(permis.has(p.getState().t), String(p.getState().t)));
  p.setSpeed(4);
  p.play();
  let duree = 0;
  while (p.getState().status === "playing") {
    h.avancer(16);
    duree += 16;
    assert.ok(duree < 400_000);
  }
  proche(duree, ligne.total / 4, 32);
  p.seek(30550);
  p.stepForward();
  assert.deepEqual([p.getState().t, p.getState().status], [30600, "paused"]);
});
