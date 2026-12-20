import { expect, test } from "@playwright/test";
import type { Page, TestInfo } from "@playwright/test";
import { readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { pathToFileURL } from "node:url";
import brut from "../src/data/trace.json" with { type: "json" };
import { adresse, dist, ouvrir } from "./open.ts";

const reperes = `${adresse}#reperes`;
const simulation = (page: Page) => page.locator("main[data-t]");
const s = (t: number) => `${String(t / 1000).replace(".", ",")} s`;

test.beforeEach(async ({ page }) => {
  await page.setViewportSize({ width: 1366, height: 630 });
});

test("les chiffres de Repères sont ceux comptés dans la trace", async ({ page }) => {
  // Comptés ici directement dans le fichier, sans le code du site.
  const messages = brut.events.filter((e) => e.kind === "message") as { type: string; t: number; src: string; at: string }[];
  const modules = ["S", "N1", "N2", "N3", "N4", "N5", "N6"];
  const liens = modules.flatMap((a, i) =>
    modules.slice(i + 1).map((b) => `${a} ${b} ${messages.filter((m) => [m.src, m.at].sort().join() === [a, b].sort().join()).length}`),
  );
  const types = [...new Set(messages.map((m) => m.type))];
  const tableau = Object.fromEntries(types.map((x) => {
    const recus = messages.filter((m) => m.type === x);
    return [x, [String(recus.length), s(Math.min(...recus.map((m) => m.t)))]];
  }));

  await page.goto(reperes);
  const lu = await page.evaluate(() => {
    const propre = (e: Element) => e.textContent!.replaceAll("\u00A0", " ");
    return {
      liens: [...document.querySelectorAll<SVGElement>("[data-lien]")].map((e) => e.dataset.lien!),
      nombres: Object.fromEntries([...document.querySelectorAll<SVGElement>("[data-nombre]")].map((e) => [e.dataset.nombre, e.textContent])),
      pointilles: document.querySelectorAll("[data-lien][stroke-dasharray]").length,
      tableau: Object.fromEntries(
        [...document.querySelectorAll("[data-messages] tbody tr")].map((l) => [l.children[0]!.textContent, [propre(l.children[5]!), propre(l.children[6]!)]]),
      ),
      parametres: Object.fromEntries([...document.querySelectorAll<HTMLElement>("[data-parametre]")].map((e) => [e.dataset.parametre, propre(e)])),
      textes: propre(document.querySelector("main[data-reperes]")!),
    };
  });
  expect(lu.liens.sort()).toEqual(liens.sort());
  expect(lu.nombres).toEqual(
    Object.fromEntries(liens.map((l) => l.split(" ")).filter((l) => l[2] !== "0").map(([a, b, n]) => [`${a} ${b}`, n])),
  );
  expect(liens.filter((l) => l.endsWith(" 0"))).toHaveLength(4);
  expect(lu.pointilles).toBe(4);
  expect(lu.tableau).toEqual(tableau);
  expect(Object.keys(lu.tableau)).toHaveLength(18);
  const p = brut.params;
  expect(lu.parametres).toEqual({
    K: String(p.K), d1: s(p.d1), tHint: s(p.tHint), d2: s(p.d2), d3: s(p.d3), tCrash: s(p.tCrash), d4: s(p.d4),
    pingTimeout: s(p.pingTimeout), dTest: s(p.dTest), opTimeout: s(p.opTimeout), invalidateTimeout: s(p.invalidateTimeout),
    redirectTTL: String(p.redirectTTL), replicatedNode: String(p.replicatedNode), backupNode: String(p.backupNode),
    "sim-time-limit": s(p.simTimeLimit),
  });
  expect(lu.textes).toContain(`${liens.length} liens de ${brut.linkDelay} ms`);
  expect(lu.textes).toContain(`${messages.length} en tout`);
  expect(lu.textes).toContain(`Les ${brut.events.length} événements`);
});

test("chaque lien de Repères ouvre son instant", async ({ page }) => {
  await page.goto(reperes);
  await page.locator("main[data-reperes]").waitFor();
  const fautes = await page.evaluate(async () => {
    const aller = async (f: () => void) => {
      const change = new Promise((suite) => addEventListener("hashchange", suite, { once: true }));
      f();
      await change;
      await new Promise((suite) => setTimeout(suite, 0));
    };
    const r: string[] = [];
    const nombre = document.querySelectorAll("main[data-reperes] a").length;
    // Le premier lien est le retour.
    for (let i = 1; i < nombre; i++) {
      const lien = document.querySelectorAll<HTMLAnchorElement>("main[data-reperes] a")[i]!;
      const t = String(Math.round(Number(lien.getAttribute("href")!.slice(3)) * 1000));
      const premier = Number(/[\d,]+(?=( –.*)? ?\u00A0?s$)/.exec(lien.textContent!.replace(/ – .*/, " s"))?.[0].replace(",", "."));
      if (Math.round(premier * 1000) !== Number(t)) r.push(`« ${lien.textContent} » mène à ${t}`);
      await aller(() => lien.click());
      const main = document.querySelector<HTMLElement>("main[data-t]")!;
      if (main.dataset.t !== t || main.getBoundingClientRect().height === 0 || document.querySelector("[data-reperes]")) r.push(`${t} : pas ouvert`);
      await aller(() => (location.hash = "reperes"));
    }
    if (nombre !== 1 + 10 + 6 + 18) r.push(`${nombre} liens`);
    return r;
  });
  expect(fautes).toEqual([]);
});

/** Plus grand écart de couleur entre deux images, sur 255. */
const ecartMax = (page: Page, a: Buffer, b: Buffer) =>
  page.evaluate(async (images) => {
    const [p, q] = await Promise.all(images.map(async (i) => {
      const image = await createImageBitmap(await (await fetch(`data:image/png;base64,${i}`)).blob());
      const toile = new OffscreenCanvas(image.width, image.height).getContext("2d")!;
      toile.drawImage(image, 0, 0);
      return toile.getImageData(0, 0, image.width, image.height).data;
    })) as [Uint8ClampedArray, Uint8ClampedArray];
    return p.length === q.length ? p.reduce((m, x, i) => Math.max(m, Math.abs(x - q[i]!)), 0) : 255;
  }, [a.toString("base64"), b.toString("base64")]);

test("aller à Repères et revenir garde l'instant, l'onglet, le filtre et l'inspection", async ({ page }) => {
  await ouvrir(page, 30575);
  await page.getByRole("tab", { name: "Filtre" }).click();
  await page.getByRole("checkbox", { name: "PING, 6" }).click();
  await page.locator("[data-cellule='N6 20']").click();
  const lacher = () => page.evaluate(() => (document.activeElement as HTMLElement).blur());
  await lacher();
  const contenu = () => simulation(page).evaluate((e) => e.innerHTML);
  const [avant, texteAvant] = [await page.screenshot(), await contenu()];
  for (const retour of ["lien", "navigateur"]) {
    await page.getByRole("link", { name: /^Le projet/ }).press("Enter");
    await expect(page.getByRole("heading", { name: "Mémoire partagée distribuée", level: 1 })).toBeFocused();
    await expect(page).toHaveTitle("Le projet – Simulation DSM");
    await expect(simulation(page)).toBeHidden();
    // Espace fait défiler Repères, sans lancer la lecture.
    await page.keyboard.press("Space");
    await expect.poll(() => page.evaluate(() => scrollY)).toBeGreaterThan(100);
    await expect(simulation(page)).toHaveAttribute("data-statut", "paused");
    if (retour === "lien") await page.getByRole("link", { name: "Retour à la simulation" }).click();
    else await page.goBack();
    await expect(simulation(page)).toBeVisible();
    await expect(simulation(page)).toHaveAttribute("data-t", "30575");
    await expect(page).toHaveTitle("Simulation DSM");
    await expect(page.getByRole("tab", { name: "Filtre : 17 types sur 18" })).toHaveAttribute("aria-selected", "true");
    await expect(page.getByRole("link", { name: /^Le projet/ })).toBeFocused();
    await lacher();
    expect(await contenu(), `même contenu au retour par le ${retour}`).toBe(texteAvant);
    // Le navigateur ne lisse pas toujours les bords de la même façon : quelques pixels changent de 5 sur 255.
    expect(await ecartMax(page, avant, await page.screenshot()), `même image au retour par le ${retour}`).toBeLessThanOrEqual(8);
  }
});

test("ouvrir Repères arrête la lecture, et le retour reprend au même instant", async ({ page }) => {
  await ouvrir(page, 30560);
  await page.getByRole("button", { name: "Lecture" }).click();
  await expect(simulation(page)).not.toHaveAttribute("data-t", "30560");
  await page.getByRole("link", { name: /^Le projet/ }).click();
  await expect(simulation(page)).toHaveAttribute("data-statut", "paused");
  const t = await simulation(page).getAttribute("data-t");
  await page.goBack();
  await expect(simulation(page)).toBeVisible();
  await expect(simulation(page)).toHaveAttribute("data-t", t!);
});

for (const [width, height] of [[1366, 630], [1920, 1080], [320, 640]] as const) {
  test(`Repères en ${width} × ${height} : image, textes lisibles, rien sur le côté`, async ({ page }) => {
    await page.setViewportSize({ width, height });
    await page.goto(reperes);
    await page.locator("main[data-reperes]").waitFor();
    const fautes = await page.evaluate(() => {
      const r: string[] = [];
      const u = Math.max(0.93, Math.min(innerWidth / 1366, innerHeight / 630));
      const racine = document.documentElement;
      if (racine.scrollWidth > racine.clientWidth) r.push(`défile de ${racine.scrollWidth - racine.clientWidth} px`);
      for (const e of document.querySelectorAll("main[data-reperes] *")) {
        const st = getComputedStyle(e);
        if (st.boxShadow !== "none" || st.backgroundImage !== "none" || st.borderRadius !== "0px" || st.filter !== "none") r.push(`décor : ${e.outerHTML.slice(0, 80)}`);
        const texte = [...e.childNodes].some((n) => n.nodeType === 3 && n.textContent!.trim());
        if (!texte || e.closest(".sr-only")) continue;
        const taille = Number.parseFloat(st.fontSize) / (e.closest("svg") ? 1 : u);
        if (taille < 13.99) r.push(`« ${e.textContent} » : ${taille}`);
        const b = e.getBoundingClientRect();
        if (b.right > innerWidth && !e.closest(".overflow-x-auto")) r.push(`« ${e.textContent} » sort de la page`);
      }
      return r;
    });
    expect(fautes).toEqual([]);
    await expect(page).toHaveScreenshot(`reperes-${width}.png`, { fullPage: true });
  });
}

/** Copie de la page construite, abîmée exprès. */
function abimer(info: TestInfo, cherche: RegExp, remplace: string): string {
  const html = readFileSync(join(dist, "index.html"), "utf8");
  const n = [...html.matchAll(new RegExp(cherche, "g"))].length;
  expect(n, `${cherche}`).toBeGreaterThan(0);
  const copie = info.outputPath("copie.html");
  writeFileSync(copie, html.replaceAll(new RegExp(cherche, "g"), remplace));
  return pathToFileURL(copie).href;
}

const TRACES: [string, RegExp, string, string][] = [
  ["version inconnue", /=\{schema:\w+,source:/, "={schema:`autre`,source:", "version de trace inconnue"],
  ["type inconnu", /\{n:116,t:50100,at:`N1`,kind:`message`,type:`REDIRECT`/, "{n:116,t:50100,at:`N1`,kind:`message`,type:`AUTRE`", "événement 116 : type de message inconnu"],
];
for (const [nom, cherche, remplace, cause] of TRACES) {
  test(`trace invalide, ${nom} : la cause seule, jamais une moitié d'image`, async ({ page }, info) => {
    await page.goto(abimer(info, cherche, remplace));
    await expect(page.getByRole("alert")).toHaveText(`La trace n’a pas pu être chargéeCause : ${cause}`);
    await expect(page.locator("[data-cellule]")).toHaveCount(0);
  });
}

test("erreur dans un composant : même écran, avec un bouton pour rouvrir à 0 s", async ({ page }) => {
  await ouvrir(page, 30600);
  await page.evaluate(() => {
    Array.prototype.findLastIndex = () => {
      throw new Error("panne provoquée");
    };
  });
  await page.getByRole("tab", { name: "Journal" }).click();
  await expect(page.getByRole("alert")).toContainText("Cause : panne provoquée");
  await expect(page.locator("[data-cellule]")).toHaveCount(0);
  await page.getByRole("button", { name: "Rouvrir à 0 s" }).click();
  await expect(simulation(page)).toHaveAttribute("data-t", "0");
});

test("polices illisibles : la page s'ouvre avec celles du système, sans nom hors du diagramme", async ({ page }, info) => {
  await page.goto(`${abimer(info, /data:font\/woff2;base64,[\w+/=]+/, "data:font/woff2;base64,AAAA")}#t=30.6`);
  await expect(simulation(page)).toHaveAttribute("data-t", "30600");
  expect(await page.evaluate(() => [...document.fonts].map((f) => f.status))).toEqual(["error", "error"]);
  const fautes = await page.evaluate(() => {
    const noms = [...document.querySelectorAll("[data-nom]")];
    const boites = noms.map((e) => e.querySelector("rect")!.getBoundingClientRect());
    return noms.flatMap((e, i) => {
      const [a, texte] = [boites[i]!, e.querySelector("text")!.getBoundingClientRect()];
      const touche = boites.some((b, j) => j > i && a.left < b.right && b.left < a.right && a.top < b.bottom && b.top < a.bottom);
      return touche || texte.right > a.right + 1 || a.right > 441 ? [e.textContent] : [];
    });
  });
  expect(await page.locator("[data-nom]").count()).toBe(2);
  expect(fautes).toEqual([]);
});

test.describe("sans JavaScript", () => {
  test.use({ javaScriptEnabled: false });
  test("une phrase l'explique, avec le déroulement", async ({ page }) => {
    await page.goto(adresse);
    await expect(page.locator("noscript p")).toBeVisible();
    await expect(page.locator("noscript p")).toContainText("Cette page a besoin de JavaScript");
    await expect(page.locator("noscript tr")).toHaveCount(10);
    await expect(page.locator("noscript tr").last()).toBeVisible();
    await expect(page.locator("#root")).toBeHidden();
  });
});
