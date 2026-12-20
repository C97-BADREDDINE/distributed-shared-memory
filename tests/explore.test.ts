import assert from "node:assert/strict";
import test from "node:test";
import { captions, loadTrace } from "../src/data/index.ts";
import { stateAt } from "../src/engine/state.ts";
import { buildTimeline } from "../src/engine/timeline.ts";
import type { MessageType } from "../src/engine/types.ts";
import { decrire, UTILES } from "../src/layout/inspect.ts";
import { arretsDe, compterParType, journalDe, TOUS, visible } from "../src/layout/journal.ts";
import { createPlayer } from "../src/player/player.ts";

const trace = loadTrace();
const lignes = journalDe(trace);
const ligne = buildTimeline(trace, captions);
const regle2 = new Set<MessageType>(["INVALIDATE", "INVALIDATE_ACK"]);

test("les 128 lignes du journal couvrent une fois chacun des 168 messages et des 11 temporisateurs", () => {
  assert.equal(lignes.length, 128);
  assert.deepEqual(lignes.flatMap((l) => l.n).sort((a, b) => a - b), trace.events.map((e) => e.n));
  const compte = (message: boolean) => lignes.filter((l) => (l.message !== null) === message).reduce((n, l) => n + l.nombre, 0);
  assert.equal(compte(true), 168);
  assert.equal(compte(false), 11);
  for (const l of lignes) assert.equal(l.nombre, l.n.length);
});

test("INVALIDATE et INVALIDATE_ACK seuls laissent 34 messages", () => {
  const restent = lignes.filter((l) => l.message && visible(l, regle2));
  assert.equal(restent.reduce((n, l) => n + l.nombre, 0), 34);
  const parType = compterParType(trace);
  assert.equal(parType.INVALIDATE + parType.INVALIDATE_ACK, 34);
  assert.equal(Object.values(parType).reduce((a, b) => a + b), 168);
});

test("sans filtre, les boutons de pas s'arrêtent aux 127 pas", () => {
  assert.deepEqual(arretsDe(trace, lignes, TOUS), ligne.stops);
});

test("avec un filtre, un pas saute les types décochés et ne joue que son propre trajet", () => {
  let maintenant = 0;
  let suite: (() => void) | null = null;
  const p = createPlayer(ligne, trace.chapters, {
    now: () => maintenant,
    nextFrame: (f) => {
      suite = f;
      return () => {
        suite = null;
      };
    },
  });
  const avancer = (ms: number) => {
    for (let i = 0; i < ms; i += 20) {
      maintenant += 20;
      const f = suite;
      suite = null;
      f?.();
    }
  };
  p.setStops(arretsDe(trace, lignes, regle2));
  p.seek(75000);
  p.stepForward();
  // Le trajet de OWNER_CHANGE, décoché, n'est pas joué : on part de 75,05 s.
  assert.equal(p.getState().t, 75050);
  avancer(1020);
  assert.deepEqual([p.getState().t, p.getState().status], [75100, "paused"]);
  const vus = [];
  p.seek(87000);
  for (let i = 0; i < 3; i++) {
    p.stepForward();
    p.stepForward();
    vus.push(p.getState().t);
  }
  assert.deepEqual(vus, [87300, 87350, 120000]);
  p.stepBack();
  p.stepBack();
  p.stepBack();
  assert.equal(p.getState().t, 87000);
});

test("les champs utiles de l'inspecteur sont ceux des légendes", () => {
  for (const l of lignes) {
    const legende = captions.steps.find((s) => s.t === l.t)!;
    // tHint montre l'index à la place des champs ; les 16 messages ajoutent leur nombre.
    if (!l.message || legende.head !== l.nom || l.t === 20050 || l.t === 20100) continue;
    const { champs } = decrire(trace, stateAt(trace, l.t), { genre: "evenements", n: l.n });
    const dits = champs.slice(2).map((c) => `${c.nom} ${c.valeur}`).join(", ");
    assert.equal(dits, legende.fields.replace(/(, )?16 messages/, ""), `${l.t} ${l.nom}`);
    assert.equal(champs.length - 2, UTILES[l.message].length);
  }
});

test("la cause affichée est celle de la trace", () => {
  for (const e of trace.events) {
    const { cause } = decrire(trace, stateAt(trace, e.t), { genre: "evenements", n: [e.n] });
    assert.deepEqual(cause?.n ?? [], e.cause === null ? [] : [e.cause]);
    if (cause) assert.equal(cause.t, trace.events[e.cause! - 1]!.t);
  }
  const reprise = lignes.find((l) => l.message === "INVALIDATE")!;
  assert.equal(
    decrire(trace, stateAt(trace, 75100), { genre: "evenements", n: reprise.n }).cause!.texte,
    "OWNER_CHANGE(16..19) du Serveur, n° 133 à 136",
  );
});
