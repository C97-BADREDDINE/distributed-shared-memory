// Les vérifications d'accessibilité du plan, section 7.
import { expect, test } from "@playwright/test";
import type { Page } from "@playwright/test";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { loadTrace } from "../src/data/index.ts";
import { stepsOf } from "../src/engine/steps.ts";
import { adresse, INSTANTS, ouvrir } from "./open.ts";

const trace = loadTrace();
const onglet = (page: Page, name: string | RegExp) => page.getByRole("tab", { name }).click();

/** Contraste WCAG entre deux couleurs "r, g, b". */
function contraste(a: number[], b: number[]): number {
  const l = (c: number[]) => {
    const [r, v, bl] = c.map((x) => (x / 255 <= 0.04045 ? x / 255 / 12.92 : ((x / 255 + 0.055) / 1.055) ** 2.4));
    return 0.2126 * r! + 0.7152 * v! + 0.0722 * bl!;
  };
  const [x, y] = [l(a), l(b)].sort((p, q) => q - p) as [number, number];
  return (x + 0.05) / (y + 0.05);
}

/** Pour chaque texte visible : sa couleur, et la première couleur pleine dessous. */
function couleurs(): { texte: string; devant: number[]; derriere: number[] }[] {
  const rvb = (s: string) => {
    const m = s.match(/[\d.]+/g)?.map(Number);
    return !s.startsWith("rgb") || !m || m[3] === 0 ? null : m.slice(0, 3);
  };
  return [...document.querySelectorAll("body *")].flatMap((e) => {
    const texte = [...e.childNodes].filter((n) => n.nodeType === 3).map((n) => n.textContent).join("").trim();
    const zone = document.createRange();
    zone.selectNodeContents(e);
    const b = zone.getClientRects()[0];
    if (!texte || !b || b.width < 2 || e.closest(".sr-only, option, script, style")) return [];
    const dessous = document.elementsFromPoint(b.x + b.width / 2, b.y + b.height / 2);
    const rang = dessous.indexOf(e);
    // Hors de la fenêtre, ou coupé par une liste qui défile.
    if (rang < 0) return [];
    const svg = e instanceof SVGElement;
    for (const d of dessous.slice(svg ? rang + 1 : rang)) {
      const c = rvb(d instanceof SVGElement ? (d.tagName === "svg" ? "" : getComputedStyle(d).fill) : getComputedStyle(d).backgroundColor);
      if (c) return [{ texte, devant: rvb(svg ? getComputedStyle(e).fill : getComputedStyle(e).color)!, derriere: c }];
    }
    return [];
  });
}

test("contraste des textes : au moins 4,5", async ({ page }) => {
  await page.setViewportSize({ width: 1366, height: 630 });
  let pire = Infinity;
  let lus = 0;
  const faibles = new Set<string>();
  const verifier = async () => {
    for (const { texte, devant, derriere } of await page.evaluate(couleurs)) {
      const c = contraste(devant, derriere);
      lus++;
      pire = Math.min(pire, c);
      if (c < 4.5) faibles.add(`« ${texte} » : ${c.toFixed(2)}`);
    }
  };
  for (const t of INSTANTS) {
    await ouvrir(page, t);
    await verifier();
  }
  await page.locator("[data-cellule='N6 17']").click();
  for (const nom of ["Journal", "Filtre"]) {
    await onglet(page, nom);
    await verifier();
  }
  await ouvrir(page, 75100);
  await onglet(page, "Journal");
  await page.locator("[role=row][aria-current=time]").click();
  await verifier();
  // Assez haute pour que toute la page soit dans la fenêtre.
  await page.setViewportSize({ width: 1366, height: 2400 });
  await page.goto(`${adresse}#reperes`);
  await page.locator("main[data-reperes]").waitFor();
  await verifier();
  console.log(`${lus} textes lus, contraste le plus faible ${pire.toFixed(2)}`);
  expect(lus).toBeGreaterThan(3000);
  expect([...faibles]).toEqual([]);
});

test("contraste des traits qui portent un sens : au moins 3", () => {
  const css = readFileSync(join(import.meta.dirname, "..", "src", "theme.css"), "utf8");
  const plan = readFileSync(join(import.meta.dirname, "..", "src", "components", "simulation", "plan.tsx"), "utf8");
  const hex = (s: string) => [1, 3, 5].map((i) => Number.parseInt(s.slice(i, i + 2), 16));
  const couleur = (nom: string) => hex(new RegExp(`--color-${nom}: (#\\w{6})`).exec(css)![1]!);
  const ligne = hex(/LIGNE = "(#\w{6})"/.exec(plan)![1]!);
  const papier = couleur("paper");
  const fautes: string[] = [];
  const demander = (nom: string, a: number[], b: number[]) => {
    if (contraste(a, b) < 3) fautes.push(`${nom} : ${contraste(a, b).toFixed(2)}`);
  };
  demander("silences, flèches grises", ligne, papier);
  demander("case en panne", couleur("down"), papier);
  demander("contour des cases", couleur("ink"), couleur("cached"));
  for (const r of [1, 2, 3, 4]) {
    demander(`règle ${r}`, couleur(`rule-${r}`), papier);
    demander(`contour de la règle ${r} sur sa colonne`, couleur(`rule-${r}`), couleur(`wash-${r}`));
  }
  expect(fautes).toEqual([]);
});

test("cibles d'au moins 24 px, à la plus petite échelle", async ({ page }) => {
  await page.setViewportSize({ width: 1270, height: 586 });
  /** Le point visé, à 12 px du centre dans chaque direction, atteint-il encore la cible ? */
  const petites = () =>
    page.evaluate(() => {
      const r: string[] = [];
      let vues = 0;
      const cibles = "a, button:not([role=checkbox]), label, [role=slider], [data-place], [aria-label^='Journal'] [role=row]";
      for (const e of document.querySelectorAll(cibles)) {
        if (!e.getClientRects().length) continue;
        e.scrollIntoView({ block: "center", inline: "nearest" });
        const b = e.getBoundingClientRect();
        // Le curseur du temps est aussi large que la barre ; on vise sa moitié basse, sous les noms des chapitres.
        const [x, y] = [b.x + b.width / 2, e.matches("[role=slider]") ? b.bottom - 34 : b.y + b.height / 2];
        vues++;
        // Assez grande d'elle-même : on vérifie seulement que rien ne la couvre, à l'intérieur des bords arrondis au pixel.
        const d = b.width >= 24 && b.height >= 24 ? 11 : 11.9;
        for (const [dx, dy] of [[0, 0], [d, 0], [-d, 0], [0, d], [0, -d]] as const) {
          const touche = document.elementFromPoint(x + dx, y + dy);
          if (!touche || !(e.contains(touche) || touche.closest("label") === e)) {
            r.push(`${e.getAttribute("aria-label") ?? e.textContent} (${b.width.toFixed(1)} × ${b.height.toFixed(1)}) en ${dx}, ${dy}`);
            break;
          }
        }
      }
      return { r, vues };
    });
  await ouvrir(page, 87300);
  const vues: number[] = [];
  const verifier = async () => {
    const { r, vues: n } = await petites();
    expect(r).toEqual([]);
    vues.push(n);
  };
  await page.locator("[data-nom='INVALIDATE(17)']").click();
  await verifier();
  await onglet(page, "Filtre");
  await verifier();
  await onglet(page, "Journal");
  await verifier();
  await page.goto(`${adresse}#reperes`);
  await page.locator("main[data-reperes]").waitFor();
  await verifier();
  expect(vues[0]).toBeGreaterThan(175 + 15);
  expect(vues[2]).toBeGreaterThan(175 + 128);
  expect(vues[3]).toBe(35);
});

for (const [largeur, hauteur, zoom] of [[1536, 827, 2.5], [1920, 1080, 4]] as const) {
  test(`le zoom du navigateur double le texte, en ${largeur} × ${hauteur} à ${zoom * 100} %`, async ({ browser }) => {
    const mesurer = async (z: number) => {
      const page = await browser.newPage({
        viewport: { width: Math.floor(largeur / z), height: Math.floor(hauteur / z) }, deviceScaleFactor: z,
      });
      await ouvrir(page, 30600);
      const r = await page.evaluate(() => {
        const taille = (e: string) => {
          const x = document.querySelector(e)!;
          const echelle = x instanceof SVGTextElement ? x.getScreenCTM()!.a : 1;
          return Number.parseFloat(getComputedStyle(x).fontSize) * echelle;
        };
        const main = document.querySelector("main")!.getBoundingClientRect();
        const racine = document.documentElement;
        return {
          tailles: ["[data-cellule='N6 23'] text", "[data-legende] h2", "[data-legende] p", "[role=tab]", "[data-nom] text"].map(taille),
          // Tout reste atteignable en faisant défiler.
          atteint: racine.scrollWidth >= main.right - 1 && racine.scrollHeight >= main.bottom - 1,
        };
      });
      await page.close();
      return { tailles: r.tailles.map((x) => x * z), atteint: r.atteint };
    };
    const [normal, grand] = await Promise.all([mesurer(1), mesurer(zoom)]);
    expect(grand.atteint).toBe(true);
    grand.tailles.forEach((x, i) => expect(x / normal.tailles[i]!).toBeGreaterThanOrEqual(2));
  });
}

// Un clignotement compte s'il couvre plus du quart d'un rectangle de 341 × 256 px.
const LIMITE = 21824;
const pas = [0, ...stepsOf(trace).map((p) => p.t)];
const PARTS = 4;
for (let k = 0; k < PARTS; k++) {
  const taille = Math.ceil(pas.length / PARTS);
  // Chaque part recommence au dernier instant de la précédente.
  const part = pas.slice(Math.max(0, k * taille - 1), (k + 1) * taille);
  test(`aucun pas ne change assez de surface pour clignoter, en 1920 × 1080, de ${part[0]! / 1000} à ${part.at(-1)! / 1000} s`, async ({ browser }) => {
    test.setTimeout(120_000);
    const page = await browser.newPage({ viewport: { width: 1920, height: 1080 } });
    const calcul = await browser.newPage();
    await ouvrir(page, part[0]);
    let pire = 0;
    let quand = 0;
    for (const t of part) {
      await page.evaluate((s) => (location.hash = `t=${s}`), t / 1000);
      await page.locator(`main[data-t="${t}"]`).waitFor();
      const surface = await calcul.evaluate(async (image) => {
        const b = await createImageBitmap(await (await fetch(`data:image/png;base64,${image}`)).blob());
        const [w, h] = [b.width, b.height];
        const c = new OffscreenCanvas(w, h).getContext("2d", { willReadFrequently: true })!;
        c.drawImage(b, 0, 0);
        const px = c.getImageData(0, 0, w, h).data;
        const lin = Float32Array.from({ length: 256 }, (_, i) => (i / 255 <= 0.04045 ? i / 255 / 12.92 : ((i / 255 + 0.055) / 1.055) ** 2.4));
        const clarte = new Float32Array(w * h);
        for (let i = 0; i < clarte.length; i++) clarte[i] = 0.2126 * lin[px[4 * i]!]! + 0.7152 * lin[px[4 * i + 1]!]! + 0.0722 * lin[px[4 * i + 2]!]!;
        const memoire = globalThis as unknown as { avant?: Float32Array };
        const avant = memoire.avant;
        memoire.avant = clarte;
        if (!avant) return 0;
        // Sommes cumulées : la surface changée dans n'importe quel rectangle en quatre lectures.
        const cumul = new Uint32Array((w + 1) * (h + 1));
        for (let y = 0; y < h; y++) {
          let ligne = 0;
          for (let x = 0; x < w; x++) {
            const [p, q] = [avant[y * w + x]!, clarte[y * w + x]!];
            if (Math.abs(p - q) >= 0.1 && Math.min(p, q) < 0.8) ligne++;
            cumul[(y + 1) * (w + 1) + x + 1] = cumul[y * (w + 1) + x + 1]! + ligne;
          }
        }
        let max = 0;
        for (let y = 0; y + 256 <= h; y++) {
          for (let x = 0; x + 341 <= w; x++) {
            const [haut, bas] = [y * (w + 1) + x, (y + 256) * (w + 1) + x];
            max = Math.max(max, cumul[bas + 341]! - cumul[bas]! - cumul[haut + 341]! + cumul[haut]!);
          }
        }
        return max;
      }, (await page.screenshot()).toString("base64"));
      if (surface > pire) [pire, quand] = [surface, t];
    }
    console.log(`surface la plus grande : ${pire} px², à ${quand / 1000} s`);
    expect(pire).toBeGreaterThan(0);
    expect(pire).toBeLessThan(LIMITE);
  });
}

test("rien ne bouge tout seul à l'ouverture", async ({ page }) => {
  await ouvrir(page);
  await page.evaluate(() => {
    const compte = { n: 0 };
    Object.assign(window, { compte });
    new MutationObserver((m) => (compte.n += m.length)).observe(document.body, { subtree: true, childList: true, attributes: true, characterData: true });
  });
  await page.waitForTimeout(2000);
  expect(await page.evaluate(() => (window as unknown as { compte: { n: number } }).compte.n)).toBe(0);
  expect(await page.evaluate(() => document.getAnimations().length)).toBe(0);
  await expect(page.locator("main")).toHaveAttribute("data-statut", "paused");
});

test("la légende est annoncée à chaque pas, d'une pièce, sans déplacer le clavier", async ({ page }) => {
  await ouvrir(page, 30550);
  const annonce = page.getByRole("status");
  const suivant = page.getByRole("button", { name: "Étape suivante" });
  await suivant.focus();
  // Deux appuis : jouer le trajet, puis aller à sa fin.
  await page.keyboard.press("Enter");
  await page.keyboard.press("Enter");
  const visible = (await page.locator("[data-legende] p").allTextContents()).join(" ");
  const dit = (await annonce.textContent())!;
  expect(dit).toMatch(/^READ_REPLY\(20\), N6 vers N3\. |^MIGRATE\(20\), N6 vers N3\. /);
  expect(dit.endsWith(visible.split(" ").slice(-6).join(" "))).toBe(true);
  await expect(suivant).toBeFocused();
  await ouvrir(page, 85050);
  await expect(annonce).toContainText("READ_REQ(17), N2 vers N5, message ignoré.");
  await ouvrir(page, 65000);
  await expect(annonce).toHaveText("10 s sans message. N5 est en panne et aucun autre nœud ne le sait.");
});

test("pendant les 18 lectures identiques, l'annonce n'est faite qu'une fois", async ({ page }) => {
  await ouvrir(page, 10220);
  await page.evaluate(() => {
    const dites: string[] = [];
    Object.assign(window, { dites });
    const p = document.querySelector("[role=status]")!;
    new MutationObserver(() => {
      if (dites.at(-1) !== p.textContent) dites.push(p.textContent!);
    }).observe(p, { subtree: true, childList: true, characterData: true });
  });
  await page.getByRole("combobox", { name: "vitesse" }).selectOption("4");
  await page.getByRole("button", { name: "Lecture" }).click();
  await expect.poll(async () => Number(await page.locator("main").getAttribute("data-t")), { timeout: 15_000 }).toBeGreaterThan(13850);
  const dites = await page.evaluate(() => (window as unknown as { dites: string[] }).dites);
  expect(dites[0]).toBe("N4 lit les cases une par une. Chaque lecture distante demande les quatre mêmes messages.");
  expect(dites[1]).toMatch(/^DIR_REQ\(23\), N4 vers Serveur\./);
});

test("Edge expose la grille, le curseur et les onglets aux lecteurs d'écran", async ({ page }) => {
  await ouvrir(page, 30600);
  const cdp = await page.context().newCDPSession(page);
  const { nodes } = await cdp.send("Accessibility.getFullAXTree");
  const de = (role: string) => nodes.filter((n) => !n.ignored && n.role?.value === role);
  const nom = (n: (typeof nodes)[number]) => String(n.name?.value);
  expect(de("grid").map(nom)).toEqual(["Mémoire partagée : annuaire et nœuds"]);
  expect(de("row")).toHaveLength(7);
  expect(de("rowheader").map(nom)).toEqual(["Serveur", "N1", "N2", "N3", "N4", "N5", "N6"]);
  expect(de("gridcell")).toHaveLength(7 * 24);
  expect(de("gridcell").map(nom)).toContain("N3, case 20 : OWNER, valeur 1");
  expect(de("gridcell").map(nom)).toContain("annuaire, case 20 : N6, epoch 0");
  const [curseur] = de("slider");
  expect(nom(curseur!)).toBe("Instant");
  expect(curseur!.value?.value).toBeCloseTo(30.6, 5);
  // Edge rend ici un texte vide, même pour un curseur ordinaire : seul l'attribut est vérifiable sans Narrateur.
  await expect(page.getByRole("slider")).toHaveAttribute("aria-valuetext", "30,600 secondes, d2");
  expect(de("tab").map(nom)).toEqual(["Diagramme", "Journal", "Filtre"]);
  expect(de("status")).toHaveLength(1);
  // Chaque contrôle a un nom.
  for (const role of ["button", "link", "combobox", "tab", "slider"]) for (const n of de(role)) expect(nom(n), role).toMatch(/\S/);
});

for (const t of [12000, 30575, 75100, 87300]) {
  test(`contraste élevé de Windows : même image à ${t / 1000} s`, async ({ page }) => {
    await page.setViewportSize({ width: 1366, height: 630 });
    await ouvrir(page, t);
    const avant = await page.screenshot();
    await page.emulateMedia({ forcedColors: "active" });
    expect(await page.evaluate(() => matchMedia("(forced-colors: active)").matches)).toBe(true);
    expect((await page.screenshot()).equals(avant)).toBe(true);
  });
}
