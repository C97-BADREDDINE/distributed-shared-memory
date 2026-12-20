// Textes de la page contre le brouillon à corriger, checkpoint-3/captions.md.
import { expect, test } from "@playwright/test";
import type { Page } from "@playwright/test";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { loadTrace } from "../src/data/index.ts";
import { stateAt } from "../src/engine/state.ts";
import { isFast } from "../src/engine/timeline.ts";
import { silencesOf, stepsOf } from "../src/engine/steps.ts";
import { ouvrir } from "./open.ts";

const trace = loadTrace();
const pas = stepsOf(trace);
const md = readFileSync(join(import.meta.dirname, "..", "..", "checkpoint-3", "captions.md"), "utf8");

interface Textes {
  entete: string;
  titre: string;
  champs: string;
  phrase: string;
  /** Couleur de la flèche du titre. */
  fleche: string;
  regle: string;
  sujet: string;
  explication: string;
}

const lignes = md.split(/\r?\n/);
const tableau = (nombre: number) =>
  lignes.filter((l) => l.startsWith("| ")).map((l) => l.slice(1, -1).split("|").map((c) => c.trim())).filter((c) => c.length === nombre);
const ms = (s: string) => Math.round(Number(s.replace(",", ".")) * 1000);
const REGLES: Record<string, string> = { Masquage: "Masquage de panne", scénario: "Scénario" };

const SUJETS: Record<string, string> = {
  "Règle 1": "lecture et écriture", "Règle 2": "cache et invalidation", "Règle 3": "migration de propriété", Masquage: "réplication et reprise",
};

const explications = new Map(
  tableau(2).filter(([cle]) => cle !== "clé" && /^[a-z_]+\d*$/.test(cle!)).map(([cle, texte]) => [cle!, texte!]),
);
function explication(s: string) {
  const [regle, cle] = s.split(", ") as [string, string];
  return { regle: REGLES[regle] ?? regle, sujet: SUJETS[regle] ?? "", explication: explications.get(cle)! };
}

// "## d1 : N4 additionne…", et les lignes qui suivent jusqu'au titre suivant.
const entetes = new Map(
  trace.chapters.map((c, i) => [c.id, lignes.filter((l) => /^## .+ : /.test(l))[i]!.slice(3)]),
);

/** Une ligne à six colonnes du brouillon. */
function ligneDe([instant, message, champs, phrase, duMessage, pourquoi]: string[]): [number, Textes] {
  const t = ms(instant!);
  const evenement = pas.find((p) => p.t === t)!.events[0]!;
  const route = message!.includes("`");
  const n = { "Règle 1": 1, "Règle 2": 2, "Règle 3": 3, Masquage: 4 }[duMessage!];
  return [t, {
    entete: entetes.get(evenement.chapter)!,
    titre: message!.replaceAll("`", ""),
    champs: champs === "—" ? "" : champs!,
    phrase: phrase!,
    fleche: route ? `var(--color-rule-${n})` : "",
    ...explication(pourquoi!),
  }];
}
const ecrites = new Map(tableau(6).filter(([i]) => /^[\d,]+$/.test(i!)).map(ligneDe));

/** Les 72 messages identiques : les quatre modèles du brouillon, écrits pour la case 9. */
function attenduAuPas(t: number): Textes {
  const ecrite = ecrites.get(t);
  if (ecrite) return ecrite;
  const e = pas.find((p) => p.t === t)!.events[0]!;
  if (e.kind !== "message") throw new Error(`${t} ms : absent du brouillon`);
  const modele = [11850, 11900, 11950, 12000].map((x) => ecrites.get(x)!).find((m) => m.titre.startsWith(`${e.type}(`))!;
  const c = e.fields.index;
  const adapter = (s: string) =>
    s
      .replace("(9)", `(${c})`)
      .replace("case 9", `case ${c}`)
      .replaceAll("N3", `N${Math.floor(c / 4) + 1}`)
      .replace("reqId 10", `reqId ${e.fields.reqId}`)
      .replace("value 74", `value ${e.fields.value}`)
      .replace(": 624", `: ${stateAt(trace, t).nodes.N4.d1Sum}`);
  return { ...modele, titre: adapter(modele.titre), champs: adapter(modele.champs), phrase: adapter(modele.phrase) };
}

const commune = lignes.filter((l) => l.startsWith("> ")).map((l) => l.slice(2).replaceAll("**", "").trim());
function attenduEnLecture(t: number): Textes {
  const c = (pas.find((p) => p.t === t)!.events[0] as { fields: { index: number } }).fields.index;
  const distantes = Array.from({ length: 23 }, (_, i) => i).filter((i) => i < 12 || i > 15);
  return {
    entete: entetes.get("d1")!,
    titre: commune[0]!,
    champs: commune[1]!
      .replace("case 9", `case ${c}`)
      .replace("lecture 10", `lecture ${distantes.indexOf(c) + 1}`)
      .replace("624", String(stateAt(trace, t).nodes.N4.d1Sum)),
    phrase: commune[2]!,
    fleche: "",
    ...explication("Règle 1, fast"),
  };
}

const silences = new Map(tableau(4).filter(([de]) => /^[\d,]+$/.test(de!)).map(([de, a, titre, phrase]) => [ms(de!), { to: ms(a!), titre: titre!, phrase: phrase! }]));

/** Lit chaque instant dans la page, et relève les textes qui débordent. */
function lire(page: Page, instants: number[], enLecture: boolean) {
  return page.evaluate(
    async ({ instants, enLecture }) => {
      window.requestAnimationFrame = () => 0;
      const propre = (s: string | null | undefined) => (s ?? "").replaceAll("\u00A0", " ").replace(/\s+/g, " ").trim();
      const texte = (n: Node): string =>
        n instanceof SVGElement ? " → " : n.nodeType === 3 ? n.textContent! : [...n.childNodes].map(texte).join(n instanceof HTMLHeadingElement ? " " : "");
      const nombreDeLignes = (e: Element) => {
        const zone = document.createRange();
        zone.selectNodeContents(e);
        return new Set([...zone.getClientRects()].map((r) => Math.round(r.top))).size;
      };
      const textes: Record<number, Record<string, string>> = {};
      const debordements: string[] = [];
      for (const t of instants) {
        if (document.querySelector<HTMLElement>("main")!.dataset.t !== String(t)) {
          const change = new Promise((suite) => addEventListener("hashchange", suite, { once: true }));
          location.hash = `t=${t / 1000}`;
          await change;
        }
        if (enLecture) {
          document.body.dispatchEvent(new KeyboardEvent("keydown", { key: " ", bubbles: true, cancelable: true }));
          for (let i = 0; i < 3; i++) await new Promise<void>((suite) => queueMicrotask(suite));
        }
        const main = document.querySelector<HTMLElement>("main")!;
        if (main.dataset.t !== String(t) || (main.dataset.statut === "playing") !== enLecture) {
          debordements.push(`${t} ms : la page est à ${main.dataset.t}, ${main.dataset.statut}`);
        }
        const legende = document.querySelector("[data-legende]")!;
        const regle = document.querySelector("[data-regle]");
        const p = [...legende.querySelectorAll("p")];
        const titre = legende.querySelector("h2")!;
        textes[t] = {
          entete: propre(document.querySelector("header > div > span:last-child")!.textContent),
          titre: propre(texte(titre)),
          champs: p.length > 1 ? propre(p[0]!.textContent) : "",
          phrase: propre(p.at(-1)!.textContent),
          fleche: titre.querySelector("path")?.getAttribute("stroke") ?? "",
          regle: propre(regle?.querySelector(".font-bold")?.textContent),
          sujet: propre(regle?.querySelector("[data-sujet]")?.textContent),
          explication: propre(regle?.querySelector("p")?.textContent),
        };
        // Le titre et les champs sur une ligne, la phrase sur deux au plus, tout dans sa colonne.
        const fautes: [boolean, string][] = [
          [(titre.lastElementChild ?? titre).getBoundingClientRect().right > legende.getBoundingClientRect().right + 0.5, "titre trop large"],
          [titre.scrollWidth > titre.clientWidth, "titre trop large"],
          [p.length > 1 && nombreDeLignes(p[0]!) > 1, "champs sur plusieurs lignes"],
          [nombreDeLignes(p.at(-1)!) > 2, "phrase de plus de deux lignes"],
        ];
        const bas = document.querySelector("[aria-label='Chapitres et silences']")!.getBoundingClientRect().top;
        for (const bloc of [legende, regle]) {
          if (bloc) fautes.push([bloc.getBoundingClientRect().bottom > bas, "descend sur la barre de temps"], [bloc.scrollWidth > bloc.clientWidth, "sort de sa colonne"]);
        }
        for (const [faute, nom] of fautes) if (faute) debordements.push(`${t} ms : ${nom}`);
      }
      return { textes, debordements };
    },
    { instants, enLecture },
  );
}

test.beforeEach(async ({ page }) => {
  await page.setViewportSize({ width: 1366, height: 630 });
  await ouvrir(page);
});

test("le brouillon est lu en entier", () => {
  expect(ecrites.size).toBe(127 - 72 + 4 + 2);
  expect(silences.size).toBe(11);
  expect(explications.size).toBe(29);
  expect(commune).toHaveLength(3);
});

test("en pause, les 127 pas ont le texte du brouillon, et aucun ne déborde", async ({ page }) => {
  const attendu = Object.fromEntries(pas.map((p) => [p.t, attenduAuPas(p.t)]));
  const { textes, debordements } = await lire(page, pas.map((p) => p.t), false);
  expect(textes).toEqual(attendu);
  expect(debordements).toEqual([]);
});

test("en lecture, les 72 messages identiques partagent la légende du brouillon", async ({ page }) => {
  const rapides = pas.map((p) => p.t).filter(isFast);
  expect(rapides).toHaveLength(72);
  const { textes, debordements } = await lire(page, rapides, true);
  expect(textes).toEqual(Object.fromEntries(rapides.map((t) => [t, attenduEnLecture(t)])));
  expect(debordements).toEqual([]);
});

test("en lecture, les 55 autres pas gardent leur propre texte", async ({ page }) => {
  const autres = pas.map((p) => p.t).filter((t) => !isFast(t));
  const { textes, debordements } = await lire(page, autres, true);
  expect(textes).toEqual(Object.fromEntries(autres.map((t) => [t, attenduAuPas(t)])));
  expect(debordements).toEqual([]);
});

test("les 11 silences ont le texte du brouillon, sans règle", async ({ page }) => {
  const milieux = silencesOf(trace).map((s) => {
    const ecrit = silences.get(s.from)!;
    expect(ecrit.to).toBe(s.to);
    return [(s.from + s.to) / 2, {
      entete: s.from === 0 ? "état initial" : "aucun message",
      titre: ecrit.titre, champs: "", phrase: ecrit.phrase, fleche: "",
      // À l'ouverture, la liste des touches prend la place de la règle.
      regle: s.from === 0 ? "Espace" : "", sujet: "", explication: "",
    }] as const;
  });
  const { textes, debordements } = await lire(page, milieux.map(([t]) => t), false);
  expect(textes).toEqual(Object.fromEntries(milieux));
  expect(debordements).toEqual([]);
});
