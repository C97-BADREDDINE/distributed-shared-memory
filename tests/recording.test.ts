import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import test from "node:test";
import { isDeepStrictEqual } from "node:util";
import { loadTrace } from "../src/data/index.ts";
import { stateAfter } from "../src/engine/state.ts";
import type { MessageEvent, Trace } from "../src/engine/types.ts";
import { construire, ecrire, SORTIE } from "../tools/elog2trace.ts";
import {
  ecartsConsole, ecartsEnvois, ecartsEtats, ecartsEvenements, ecartsInvariants, ecartsVisibles,
} from "./checks.ts";

const trace = loadTrace();

test("trace.json est bien celui que l'enregistrement produit", () => {
  assert.equal(readFileSync(SORTIE, "utf8"), ecrire(construire()));
});

test("179 événements : 168 messages et 11 temporisateurs, comme dans l'enregistrement", () => {
  assert.equal(trace.events.filter((e) => e.kind === "message").length, 168);
  assert.equal(trace.events.filter((e) => e.kind === "timer").length, 11);
  assert.deepEqual(ecartsEvenements(trace), []);
});

test("la console, deuxième sortie du programme, donne les mêmes en-têtes et les mêmes lignes", () => {
  assert.deepEqual(ecartsConsole(trace), []);
});

test("l'état du moteur est juste après chacun des 179 événements", () => {
  assert.deepEqual(ecartsEtats(trace), []);
});

test("les 168 messages envoyés sont prédits par l'état reconstruit", () => {
  assert.deepEqual(ecartsEnvois(), { ecarts: [], envois: 168 });
});

test("chaque valeur affichée ou envoyée est celle de la trace au même instant", (t) => {
  const { ecarts, lues } = ecartsVisibles(trace);
  assert.deepEqual(ecarts, []);
  assert.ok(lues > 280, `seulement ${lues} valeurs lues`);
  t.diagnostic(`${lues} valeurs comparées`);
});

test("les invariants du protocole tiennent après chaque événement", () => {
  assert.deepEqual(ecartsInvariants(trace), []);
});

test("les 56 lignes lisibles dans les captures du rapport sont dans l'enregistrement, dans l'ordre", () => {
  const captures = readFileSync(join(import.meta.dirname, "capture-lines.txt"), "utf8").trim().split("\n");
  assert.equal(captures.length, 56);
  const init = captures.filter((l) => l.includes("INIT"));
  const suite = captures.filter((l) => !l.includes("INIT"));
  assert.equal(init.length, 7);
  const lignes = trace.events.flatMap((e) => e.log);
  let apres = 0;
  for (const l of suite) {
    const i = lignes.indexOf(l, apres);
    assert.ok(i >= 0, l);
    apres = i + 1;
  }
});

// ---- Les contrôles détectent-ils vraiment une erreur ?

const tous = (t: Trace) => ({
  evenements: ecartsEvenements(t).length,
  etats: ecartsEtats(t).length,
  invariants: ecartsInvariants(t).length,
  visibles: ecartsVisibles(t).ecarts.length,
});
function abimee(faire: (t: Trace) => void): Trace {
  const t = structuredClone(trace);
  faire(t);
  return t;
}
const ev = (t: Trace, n: number) => t.events[n - 1]!;

test("une époque fausse est détectée", () => {
  const r = tous(abimee((t) => (ev(t, 110).changes["epoch[20]"] = 0)));
  assert.ok(r.etats > 0 && r.invariants > 0 && r.visibles > 0, JSON.stringify(r));
});
test("un copyset faux est détecté", () => {
  const r = tous(abimee((t) => (ev(t, 110).changes["copyset[20]"] = [4])));
  assert.ok(r.etats > 0 && r.invariants > 0, JSON.stringify(r));
});
test("une valeur de message fausse est détectée", () => {
  const r = tous(abimee((t) => ((ev(t, 110) as MessageEvent).fields.value = 2)));
  assert.ok(r.evenements > 0, JSON.stringify(r));
});
test("deux événements inversés sont détectés", () => {
  // 109 et 110 : READ_REPLY puis MIGRATE, au même instant.
  const r = tous(
    abimee((t) => {
      const [a, b] = [ev(t, 109), ev(t, 110)];
      t.events[108] = { ...b, n: 109 };
      t.events[109] = { ...a, n: 110 };
    }),
  );
  assert.ok(r.evenements > 0 && r.etats > 0, JSON.stringify(r));
});
test("chacun des changements d'état est contrôlé : en retirer un seul est toujours détecté", (t) => {
  let essais = 0;
  for (const e of trace.events) {
    for (const cle of Object.keys(e.changes)) {
      essais++;
      // L'état après l'événement suffit : le comparer évite de tout rejouer 266 fois.
      const sans = abimeeLegere(e.n, cle);
      assert.ok(changeEtat(sans, e.n), `événement ${e.n}, ${cle}`);
    }
  }
  assert.equal(essais, 266);
  t.diagnostic(`${essais} changements retirés un par un`);
});

function abimeeLegere(n: number, cle: string): Trace {
  const { [cle]: _retire, ...changes } = ev(trace, n).changes;
  return { ...trace, events: trace.events.map((e) => (e.n === n ? { ...e, changes } : e)) };
}
// Le bon état, déjà prouvé égal à celui des gestionnaires réécrits, sert de référence.
const changeEtat = (t: Trace, n: number) => !isDeepStrictEqual(stateAfter(t, n), stateAfter(trace, n));
