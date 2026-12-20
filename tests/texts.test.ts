import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";
import test from "node:test";

const racine = join(import.meta.dirname, "..");
const ignores = new Set(["node_modules", "dist", "test-results", ".git"]);

function fichiers(dossier: string): string[] {
  return readdirSync(dossier, { withFileTypes: true }).flatMap((f) => {
    if (ignores.has(f.name)) return [];
    const chemin = join(dossier, f.name);
    return f.isDirectory() ? fichiers(chemin) : [chemin];
  });
}
const texte = fichiers(racine).filter((f) => !/\.(woff2|png)$/.test(f));
const source = texte.filter((f) => f.startsWith(join(racine, "src")) && !f.endsWith(".txt"));
const lire = (f: string) => readFileSync(f, "utf8");

// Décor interdit par le plan (section 2.4). Les noms commencent une classe ou une propriété CSS.
const interdits: [string, RegExp][] = [
  ["dégradé", /gradient/i],
  ["ombre", /\bshadow-|(box|text)-shadow|drop-shadow/i],
  ["flou", /\bblur\b|backdrop-/i],
  ["arrondi", /\brounded\b|border-radius/i],
  ["mode sombre", /\bdark:|prefers-color-scheme/i],
  ["texte de remplissage", /lorem|ipsum/i],
  ["emoji", /\p{Emoji_Presentation}|\uFE0F/u],
  ["autre police", /\b(Inter|Roboto|Poppins)\b/],
];
const fautes = (s: string) => interdits.filter(([, motif]) => motif.test(s)).map(([nom]) => nom);

test("aucun décor interdit dans le code du site", () => {
  assert.ok(source.length > 5);
  for (const f of source) assert.deepEqual(fautes(lire(f)), [], f);
});

test("la recherche de décor interdit détecte chaque cas", () => {
  const exemples = ["bg-gradient-to-r", "shadow-md", "backdrop-blur", "rounded-lg", "dark:bg", "Lorem", "🚀", "Inter"];
  exemples.forEach((e, i) => assert.ok(fautes(e).includes(interdits[i]![0]), e));
});

test("le site se présente comme un projet : aucun renvoi à un rapport ni à un énoncé", () => {
  const scolaire = /§|\brapport\b|énoncé|questions? de réflexion|\bTP\b|devoir/i;
  assert.ok(scolaire.test("rapport, § 7"));
  for (const f of [...source, join(racine, "index.html"), join(racine, "README.md")]) {
    assert.equal(scolaire.exec(lire(f))?.[0], undefined, f);
  }
});

// Empreintes des noms des auteurs et du compte Windows : les noms ne sont pas écrits ici.
const noms = new Set([
  "f13548327829d4eb6148dc12c6c55ed89ca86f2d9a5c6234e57835d2377d8694",
  "fd571977e93139539da635a85d75997f463310fe33ef0878800c8ead48456403",
  "515356da4b56b01aedac827c23f1a153b1d4c5dff4ed3a1e91f0a24a20fc4e92",
  "13d6c9fc5ccde06be3dc17698404a07d2b26310435166f9bed16f4387c244cda",
  "9f9fc168358991b7ede2128a9ce33dfa7e0ce2f1bc071d5ce9ad2d45ce7f0144",
]);
const empreinte = (mot: string) => createHash("sha256").update(mot).digest("hex");
const contientUnNom = (s: string, liste = noms) =>
  [...new Set(s.toLowerCase().match(/\p{L}{4,40}/gu) ?? [])].some((mot) => liste.has(empreinte(mot)));

test("la recherche de noms fonctionne", () => {
  const essai = new Set([empreinte("exemplefictif")]);
  assert.ok(contientUnNom("C:\\Users\\ExempleFictif\\Documents", essai));
  assert.ok(!contientUnNom("propriétaire de la case 20", essai));
});

test("aucun nom d'auteur dans le projet ni dans la page construite", () => {
  const page = join(racine, "dist", "index.html");
  assert.ok(statSync(page).size > 0, "lancer d'abord npm run build");
  for (const f of [...texte, page]) assert.ok(!contientUnNom(lire(f)), f);
});
