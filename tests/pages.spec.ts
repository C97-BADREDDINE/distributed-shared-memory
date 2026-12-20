import { expect, test } from "@playwright/test";
import { readdirSync } from "node:fs";
import { join } from "node:path";
import { pathToFileURL } from "node:url";
import { build } from "vite";
import { loadTrace } from "../src/data/index.ts";
import { stateAt } from "../src/engine/state.ts";
import { NODES } from "../src/engine/types.ts";
import { adresse as page0, dist, INSTANTS, lireSansAvancer, ouvrir } from "./open.ts";

test("la construction donne un seul fichier", () => {
  expect(readdirSync(dist)).toEqual(["index.html"]);
});

test("la page s'ouvre par double-clic, sans autre fichier ni autre hôte", async ({ page }) => {
  const demandes: string[] = [];
  const erreurs: string[] = [];
  page.on("request", (r) => {
    if (!r.url().startsWith("data:")) demandes.push(r.url());
  });
  page.on("console", (m) => {
    if (m.type() === "error" || m.type() === "warning") erreurs.push(m.text());
  });
  page.on("pageerror", (e) => erreurs.push(e.message));
  await page.goto(page0);
  await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
  expect(demandes).toEqual([page0]);
  expect(erreurs).toEqual([]);
});

test("les deux polices sont chargées et utilisées", async ({ page }) => {
  await page.goto(page0);
  await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
  const polices = await page.evaluate(() =>
    [...document.fonts].map((f) => `${f.family.replaceAll('"', "")} ${f.status}`).sort(),
  );
  expect(polices).toEqual(["Atkinson Mono loaded", "Atkinson Next loaded"]);
  // Ce que le navigateur dessine vraiment, et non ce que la feuille de style demande.
  const cdp = await page.context().newCDPSession(page);
  await cdp.send("DOM.enable");
  await cdp.send("CSS.enable");
  const { root } = await cdp.send("DOM.getDocument");
  const { nodeId } = await cdp.send("DOM.querySelector", { nodeId: root.nodeId, selector: "#root" });
  const { fonts } = await cdp.send("CSS.getPlatformFontsForNode", { nodeId });
  const { nodeIds } = await cdp.send("DOM.querySelectorAll", { nodeId: root.nodeId, selector: "#root *" });
  const dessinees = new Set(fonts.map((f) => f.familyName));
  for (const id of nodeIds) {
    const r = await cdp.send("CSS.getPlatformFontsForNode", { nodeId: id });
    for (const f of r.fonts) dessinees.add(f.familyName);
  }
  // Le nom interne d'une police variable peut se terminer par une graisse.
  const autres = [...dessinees].filter((f) => !/^Atkinson Hyperlegible (Next|Mono)\b/.test(f));
  expect(autres).toEqual([]);
  expect([...dessinees].some((f) => f.includes("Next"))).toBe(true);
  expect([...dessinees].some((f) => f.includes("Mono"))).toBe(true);
});

test("les styles calculés n'ont ni ombre, ni flou, ni dégradé, ni arrondi", async ({ page }) => {
  await page.goto(page0);
  await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
  const fautes = await page.evaluate(() =>
    [...document.querySelectorAll("body, body *")].flatMap((e) => {
      const s = getComputedStyle(e);
      const ok =
        s.boxShadow === "none" &&
        s.textShadow === "none" &&
        s.filter === "none" &&
        s.backdropFilter === "none" &&
        s.backgroundImage === "none" &&
        s.borderRadius === "0px";
      return ok ? [] : [e.outerHTML.slice(0, 80)];
    }),
  );
  expect(fautes).toEqual([]);
});

test("les composants répondent au clavier", async ({ page }, info) => {
  const outDir = info.outputPath("essai");
  await build({ logLevel: "silent", build: { outDir, rollupOptions: { input: "tests/essai/index.html" } } });
  await page.goto(pathToFileURL(join(outDir, "tests", "essai", "index.html")).href);
  await page.getByRole("tab", { name: "Diagramme" }).focus();
  await page.keyboard.press("ArrowRight");
  await expect(page.getByRole("tab", { name: "Journal" })).toHaveAttribute("aria-selected", "true");
  await expect(page.getByText("Contenu de l'onglet Journal")).toBeVisible();
  const case1 = page.getByRole("checkbox", { name: "INVALIDATE_ACK" });
  await case1.focus();
  await page.keyboard.press("Space");
  await expect(case1).not.toBeChecked();
  await page.getByRole("combobox", { name: "vitesse" }).selectOption("2");
  await expect(page.getByRole("combobox", { name: "vitesse" })).toHaveValue("2");
});

test("l'annuaire et les 144 cases montrent l'état du moteur, aux 14 instants", async ({ page }) => {
  const trace = loadTrace();
  for (const t of INSTANTS) {
    await ouvrir(page, t);
    const etat = stateAt(trace, t);
    const attendu: Record<string, string> = {};
    for (const n of NODES) {
      etat.nodes[n].cases.forEach((k, c) => {
        const { state, data, replicaData, consec } = k;
        attendu[`${n} ${c}`] =
          state === "INVALID"
            ? replicaData === null ? "INVALID " : `REPLIQUE ${replicaData}`
            : etat.nodes[n].isCrashed
              ? `EN_PANNE ${data}`
              : `${state} ${data}${state === "OWNER" && consec[1] > 1 ? `${consec[1]}/5` : ""}`;
      });
    }
    etat.server.annuaire.forEach(([o, e], c) => {
      attendu[`S ${c}`] = `N${o}${e ? `e${e}` : ""}`;
    });
    const affiche = await page.evaluate(() =>
      Object.fromEntries([
        ...[...document.querySelectorAll<SVGElement>("[data-cellule]")].map((e) => [
          e.dataset.cellule, `${e.dataset.aspect} ${e.textContent}`,
        ]),
        ...[...document.querySelectorAll<SVGElement>("[data-annuaire]")].map((e) => [
          `S ${e.dataset.annuaire}`, e.textContent,
        ]),
      ]),
    );
    expect(affiche, `${t} ms`).toEqual(attendu);
  }
});

test("un instant inconnu dans l'adresse ouvre 0 s", async ({ page }) => {
  for (const fin of ["#t=abc", "#t=121", "#t=-1", "#autre"]) {
    await page.goto("about:blank");
    await page.goto(page0 + fin);
    await expect(page.locator("main")).toHaveAttribute("data-t", "0");
  }
});

for (const [width, height] of [[1366, 630], [1536, 827], [1920, 1080]] as const) {
  for (const t of INSTANTS) {
    test(`image à ${t / 1000} s en ${width} × ${height}`, async ({ page }) => {
      await page.setViewportSize({ width, height });
      await ouvrir(page, t);
      // La légende commune des lectures identiques n'existe qu'en lecture continue.
      if (t === 12000) await lireSansAvancer(page);
      await expect(page).toHaveScreenshot(`${width}-${String(t).padStart(5, "0")}.png`);
    });
  }
}
