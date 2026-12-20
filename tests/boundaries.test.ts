import assert from "node:assert/strict";
import { readdirSync, readFileSync } from "node:fs";
import { dirname, join, relative, resolve, sep } from "node:path";
import test from "node:test";

const src = join(import.meta.dirname, "..", "src");
// Ce que chaque dossier a le droit d'importer.
const permis: Record<string, string[]> = {
  engine: ["engine"],
  player: ["player", "engine"],
  layout: ["layout", "engine"],
};

function imports(fichier: string, texte = readFileSync(fichier, "utf8")): string[] {
  return [...texte.matchAll(/(?:\bfrom\s*|\bimport\s*\(?\s*)["']([^"']+)["']/g)].map((m) => {
    const cible = m[1]!;
    return cible.startsWith(".") ? relative(src, resolve(dirname(fichier), cible)).split(sep)[0]! : cible;
  });
}
const interdits = (dossier: string, fichier: string, texte?: string) =>
  imports(fichier, texte).filter((i) => !permis[dossier]!.includes(i));

test("moteur, lecteur et placement n'importent ni React ni l'interface", () => {
  let lus = 0;
  for (const dossier of Object.keys(permis)) {
    for (const f of readdirSync(join(src, dossier), { recursive: true, encoding: "utf8" })) {
      assert.match(f, /\.ts$/, "pas de composant ici");
      assert.deepEqual(interdits(dossier, join(src, dossier, f)), [], f);
      lus++;
    }
  }
  assert.ok(lus >= 11);
});

test("ce contrôle détecte un import interdit", () => {
  const f = join(src, "engine", "essai.ts");
  assert.deepEqual(interdits("engine", f, 'import { useState } from "react";'), ["react"]);
  assert.deepEqual(interdits("engine", f, 'import "../components/arrow.tsx";'), ["components"]);
  assert.deepEqual(interdits("engine", f, 'const x = await import("../player/player.ts");'), ["player"]);
  assert.deepEqual(interdits("engine", f, 'import { a } from "./types.ts";'), []);
});
