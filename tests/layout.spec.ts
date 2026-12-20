import { expect, test } from "@playwright/test";
import type { Page } from "@playwright/test";
import { loadTrace } from "../src/data/index.ts";
import { silencesOf, stepsOf } from "../src/engine/steps.ts";
import { flechesDe, nomDe } from "../src/layout/labels.ts";
import { rangs } from "../src/layout/rows.ts";
import { bandeDe } from "../src/layout/time.ts";
import { ouvrir } from "./open.ts";

const trace = loadTrace();
const pas = stepsOf(trace).map((p) => p.t);
const instants = [0, ...pas, ...silencesOf(trace).map((s) => (s.from + s.to) / 2), trace.end];

// Noms qui doivent être écrits quand le message arrive.
const attendus: Record<number, string[]> = {};
for (const f of flechesDe(trace, rangs(630), bandeDe(trace))) {
  const nom = nomDe(f.type, f.cases);
  const liste = (attendus[f.t] ??= []);
  if (!liste.includes(nom)) liste.push(nom);
}

/** Exécutée dans la page : toutes les fautes de mise en page à l'instant affiché. */
function fautes(noms: string[]): string[] {
  type Boite = { nom: string; x0: number; y0: number; x1: number; y1: number };
  const r: string[] = [];
  const u = document.querySelector("main")!.getBoundingClientRect().width / 1352;
  const boite = (nom: string, b: DOMRect, rogne = 0): Boite => ({
    nom, x0: b.left, y0: b.top + b.height * rogne, x1: b.right, y1: b.bottom - b.height * rogne,
  });
  const touche = (a: Boite, b: Boite) =>
    a.x0 < b.x1 - 0.5 && b.x0 < a.x1 - 0.5 && a.y0 < b.y1 - 0.5 && b.y0 < a.y1 - 0.5;

  // Chaque ligne de texte visible. Le quart haut et le quart bas d'une ligne sont presque vides.
  const textes: Boite[] = [];
  const verifierTaille = (mot: string, e: Element, echelle: number) => {
    const taille = Number.parseFloat(getComputedStyle(e).fontSize) / echelle;
    if (taille < 13.99) r.push(`« ${mot} » mesure ${taille.toFixed(1)} unités`);
  };
  for (const e of document.querySelectorAll("main svg text")) {
    verifierTaille(e.textContent!, e, 1);
    textes.push(boite(e.textContent!, e.getBoundingClientRect(), 0.25));
  }
  const marcheur = document.createTreeWalker(document.querySelector("main")!, NodeFilter.SHOW_TEXT);
  for (let n = marcheur.nextNode(); n; n = marcheur.nextNode()) {
    const e = n.parentElement!;
    const mot = n.textContent!.trim();
    if (!mot || e.closest(".sr-only, select, svg")) continue;
    verifierTaille(mot, e, u);
    const zone = document.createRange();
    zone.selectNodeContents(n);
    for (const b of zone.getClientRects()) textes.push(boite(mot, b, 0.25));
  }
  textes.forEach((a, i) => {
    for (const b of textes.slice(i + 1)) if (touche(a, b)) r.push(`« ${a.nom} » touche « ${b.nom} »`);
    if (a.x0 < 0 || a.x1 > 1352 * u + document.querySelector("main")!.getBoundingClientRect().left) r.push(`« ${a.nom} » sort de la page`);
    if (a.y1 > innerHeight + 0.5 && innerHeight >= 630 * 0.93) r.push(`« ${a.nom} » sort de la fenêtre`);
  });

  // Les noms des messages, avec leur fond, contre les pointes, la légende et les autres noms.
  const etiquettes = [...document.querySelectorAll("[data-nom]")].map((e) =>
    boite((e as SVGElement).dataset.nom!, e.querySelector("rect")!.getBoundingClientRect()),
  );
  const pointes = [...document.querySelectorAll("[data-pointe]")].map((e) => boite("pointe", e.getBoundingClientRect()));
  const blocs = ["[data-legende]", "[data-regle]"].flatMap((s) =>
    [...document.querySelectorAll(s)].map((e) => boite(s, e.getBoundingClientRect())),
  );
  etiquettes.forEach((a, i) => {
    for (const b of [...etiquettes.slice(i + 1), ...pointes, ...blocs]) if (touche(a, b)) r.push(`${a.nom} couvre ${b.nom}`);
  });
  const barre = document.querySelector("[aria-label='Chapitres et silences']")!.getBoundingClientRect();
  for (const b of blocs) if (b.y1 > barre.top + 1) r.push(`${b.nom} descend sur la barre de temps`);

  const ecrits = [...document.querySelectorAll<SVGElement>("[data-arrive]")].map((e) => e.dataset.nom!);
  if (ecrits.sort().join() !== noms.sort().join()) r.push(`noms écrits : ${ecrits} ; attendus : ${noms}`);
  return r;
}

/** Affiche chaque instant et y applique le contrôle. La boucle tourne dans la page : un seul aller-retour. */
function parcourir(
  page: Page, liste: number[], controle: (noms: string[]) => string[], noms: Record<number, string[]>,
): Promise<string[]> {
  return page.evaluate(
    async ({ controle, liste, noms }) => {
      const verifier = new Function(`return (${controle})`)() as (noms: string[]) => string[];
      const r: string[] = [];
      for (const t of liste) {
        if (document.querySelector<HTMLElement>("main")!.dataset.t !== String(t)) {
          const change = new Promise((suite) => addEventListener("hashchange", suite, { once: true }));
          location.hash = `t=${t / 1000}`;
          await change;
        }
        const affiche = document.querySelector<HTMLElement>("main")!.dataset.t;
        if (affiche !== String(t)) r.push(`${t} ms : la page montre ${affiche}`);
        r.push(...verifier(noms[t] ?? []).map((f) => `${t} ms : ${f}`));
      }
      return r;
    },
    { controle: controle.toString(), liste, noms },
  );
}

const FENETRES = [
  [1366, 586], [1366, 630], [1366, 700], [1536, 827], [1920, 1080], [1366, 900],
] as const;

for (const [width, height] of FENETRES) {
  test(`aucun texte n'en couvre un autre, à chaque pas, en ${width} × ${height}`, async ({ page }) => {
    test.setTimeout(180_000);
    await page.setViewportSize({ width, height });
    await ouvrir(page);
    const trouvees = await parcourir(page, instants, fautes, attendus);
    expect(trouvees).toEqual([]);
  });
}

test("à mi-trajet, chaque message en route a déjà son nom", async ({ page }) => {
  await page.setViewportSize({ width: 1366, height: 630 });
  await ouvrir(page);
  const enRoute = Object.fromEntries(Object.entries(attendus).map(([t, noms]) => [Number(t) - 25, noms]));
  const absents = await parcourir(page, Object.keys(enRoute).map(Number).sort((a, b) => a - b), (noms) => {
    const ecrits = [...document.querySelectorAll<SVGElement>("[data-arrive]")].map((e) => e.dataset.nom!);
    return noms.filter((n) => !ecrits.includes(n));
  }, enRoute);
  expect(absents).toEqual([]);
});

test("ce contrôle détecte un nom déplacé et un texte trop petit", async ({ page }) => {
  await page.setViewportSize({ width: 1366, height: 630 });
  await ouvrir(page, 30600);
  expect(await page.evaluate(fautes, attendus[30600]!)).toEqual([]);
  await page.evaluate(() => {
    const nom = document.querySelector("[data-nom='MIGRATE(20)']")!;
    const [a, b] = [nom, document.querySelector("[data-pointe]")!].map((e) => e.getBoundingClientRect()) as [DOMRect, DOMRect];
    nom.setAttribute("transform", `translate(${b.x - a.x} ${b.y - a.y})`);
    document.querySelector("[data-legende] p")!.setAttribute("style", "font-size: 10px");
  });
  const trouvees = (await page.evaluate(fautes, attendus[30600]!)).join("\n");
  expect(trouvees).toContain("MIGRATE(20) couvre pointe");
  expect(trouvees).toContain("unités");
});

for (const [width, height] of [[1280, 586], [1280, 720], [1280, 1024], [1366, 630], [2560, 1080]] as const) {
  test(`rien ne défile sur le côté en ${width} × ${height}`, async ({ page }) => {
    await page.setViewportSize({ width, height });
    await ouvrir(page, 75100);
    const { defile, vertical } = await page.evaluate(() => ({
      defile: document.documentElement.scrollWidth - document.documentElement.clientWidth,
      vertical: document.documentElement.scrollHeight - document.documentElement.clientHeight,
    }));
    expect(defile).toBeLessThanOrEqual(0);
    expect(vertical).toBeLessThanOrEqual(0);
  });
}
