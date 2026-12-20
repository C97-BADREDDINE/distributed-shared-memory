import { expect, test } from "@playwright/test";
import type { Page } from "@playwright/test";
import { loadTrace } from "../src/data/index.ts";
import { silencesOf, stepsOf } from "../src/engine/steps.ts";
import { scenesDe } from "../src/layout/scene.ts";
import { adresse, ouvrir } from "./open.ts";

const trace = loadTrace();
const pas = stepsOf(trace).map((p) => p.t);
const main = (page: Page) => page.locator("main");
const aT = (page: Page, t: number) => expect(main(page)).toHaveAttribute("data-t", String(t));
const statut = (page: Page, s: string) => expect(main(page)).toHaveAttribute("data-statut", s);

/** Remplace l'horloge de la page : le temps n'avance que dans lireTout. */
async function horlogeSimulee(page: Page) {
  await page.addInitScript(() => {
    let maintenant = 0;
    let suites: FrameRequestCallback[] = [];
    performance.now = () => maintenant;
    window.requestAnimationFrame = (f) => suites.push(f);
    window.cancelAnimationFrame = (n) => {
      suites[n - 1] = () => {};
    };
    Object.assign(window, {
      avancer(ms: number) {
        maintenant += ms;
        const aFaire = suites;
        suites = [];
        for (const f of aFaire) f(maintenant);
      },
    });
  });
}
/** Joue jusqu'à la fin. Rend la durée, les instants montrés et ceux où la mémoire a été redessinée. */
function lireTout(page: Page) {
  return page.evaluate(async () => {
    const { avancer } = window as unknown as { avancer(ms: number): void };
    const m = document.querySelector("main")!;
    let redessinee = false;
    const memoire = new MutationObserver(() => {
      redessinee = true;
    });
    memoire.observe(document.querySelector("[aria-label^='Mémoire partagée']")!, {
      subtree: true, childList: true, attributes: true, characterData: true,
    });
    const montres: { t: number; redessinee: boolean }[] = [];
    let duree = 0;
    while (m.dataset.statut === "playing" && duree < 400_000) {
      redessinee = false;
      avancer(50);
      duree += 50;
      // React dessine, puis l'observateur est prévenu : deux tâches courtes à laisser passer.
      for (let i = 0; i < 4; i++) await new Promise<void>((suite) => queueMicrotask(suite));
      montres.push({ t: Number(m.dataset.t), redessinee });
    }
    return { duree, montres };
  });
}

/** Tout ce que la page contient. L'ordre des attributs n'a pas de sens : il est trié. */
const contenu = (page: Page) =>
  main(page).evaluate((m) =>
    [...m.querySelectorAll("*")].map((e) => {
      const attributs = [...e.attributes].map((a) => `${a.name}=${a.value}`).sort();
      const texte = [...e.childNodes].filter((n) => n.nodeType === 3).map((n) => n.textContent).join("");
      return [e.tagName, ...attributs, texte].join(" ");
    }),
  );

test("la page s'ouvre en pause et rien ne bouge tout seul", async ({ page }) => {
  await horlogeSimulee(page);
  await ouvrir(page);
  const avant = await main(page).innerHTML();
  await page.evaluate(() => (window as unknown as { avancer(ms: number): void }).avancer(5000));
  await statut(page, "paused");
  expect(await main(page).innerHTML()).toBe(avant);
});

test("tout se joue en 313 s, et la mémoire n'est redessinée qu'aux pas", async ({ page }) => {
  test.setTimeout(120_000);
  await horlogeSimulee(page);
  await ouvrir(page);
  await page.getByRole("button", { name: "Lecture" }).click();
  await statut(page, "playing");
  const { duree, montres } = await lireTout(page);
  expect(Math.abs(duree / 1000 - 313)).toBeLessThan(313 * 0.02);
  await aT(page, trace.end);
  const scene = scenesDe(trace);
  let avant = 0;
  let dessins = 0;
  const enTrop: number[] = [];
  for (const { t, redessinee } of montres) {
    if (redessinee) dessins++;
    if (redessinee && scene(t) === scene(avant)) enTrop.push(t);
    avant = t;
  }
  expect(enTrop).toEqual([]);
  // Le contrôle voit bien les vrais changements.
  expect(dessins).toBeGreaterThan(100);
});

test("mouvement réduit : aucune flèche n'est montrée en chemin", async ({ page }) => {
  test.setTimeout(120_000);
  await page.emulateMedia({ reducedMotion: "reduce" });
  await horlogeSimulee(page);
  await ouvrir(page);
  await page.getByRole("button", { name: "Lecture" }).click();
  await statut(page, "playing");
  const { montres } = await lireTout(page);
  const permis = new Set([0, ...pas, trace.end, ...silencesOf(trace).map((s) => (s.from + s.to) / 2)]);
  expect(montres.map((m) => m.t).filter((t) => !permis.has(t))).toEqual([]);
  expect(new Set(montres.map((m) => m.t)).size).toBeGreaterThan(130);
});

test("aller à 87,4 s puis revenir à 30,6 s donne l'image ouverte directement", async ({ page, context }) => {
  await page.setViewportSize({ width: 1366, height: 630 });
  await ouvrir(page, 87400);
  await page.keyboard.press("PageUp");
  await aT(page, 85000);
  for (const t of [75000, 70000, 60000, 50000]) {
    await page.keyboard.press("PageUp");
    await aT(page, t);
  }
  for (const t of [30750, 30700, 30650, 30600]) {
    await page.keyboard.press("ArrowLeft");
    await aT(page, t);
  }
  const directe = await context.newPage();
  await directe.setViewportSize({ width: 1366, height: 630 });
  await ouvrir(directe, 30600);
  expect(await contenu(page)).toEqual(await contenu(directe));
  await expect(page).toHaveScreenshot("1366-30600.png");
});

test("127 pas en avant, puis 127 en arrière, ramènent à 0 s", async ({ page }) => {
  await ouvrir(page);
  const vus = await page.evaluate(async () => {
    const m = document.querySelector<HTMLElement>("main")!;
    const appuyer = async (key: string) => {
      document.body.dispatchEvent(new KeyboardEvent("keydown", { key, bubbles: true, cancelable: true }));
      await new Promise<void>((suite) => queueMicrotask(suite));
      return Number(m.dataset.t);
    };
    const avant: number[] = [];
    const arriere: number[] = [];
    for (let i = 0; i < 127; i++) {
      await appuyer("ArrowRight");
      // Le deuxième appui va à la fin du pas.
      avant.push(await appuyer("ArrowRight"));
    }
    for (let i = 0; i < 127; i++) arriere.push(await appuyer("ArrowLeft"));
    return { avant, arriere };
  });
  expect(vus.avant).toEqual(pas);
  expect(vus.arriere).toEqual([...pas.slice(0, -1).toReversed(), 0]);
});

test("toutes les commandes marchent sans souris", async ({ page }) => {
  await ouvrir(page);
  const ordre: string[] = [];
  for (let i = 0; i < 17; i++) {
    await page.keyboard.press("Tab");
    ordre.push(
      await page.evaluate(() => {
        const e = document.activeElement!;
        return e.getAttribute("aria-label") ?? (e instanceof HTMLSelectElement ? "vitesse" : e.textContent!);
      }),
    );
  }
  expect(ordre).toEqual([
    "Le projet : problème, solution, messages", "Diagramme", "Serveur", "réplication", "d1", "tHint", "d2", "d3", "panne", "d4", "reprise", "dTest",
    "Étape précédente", "Lecture", "Étape suivante", "vitesse", "Instant",
  ]);
  const curseur = page.getByRole("slider", { name: "Instant" });
  await expect(curseur).toBeFocused();
  await page.keyboard.press("End");
  await aT(page, 120000);
  await expect(curseur).toHaveAttribute("aria-valuenow", "120");
  await page.keyboard.press("Home");
  await aT(page, 0);
  await page.keyboard.press("PageDown");
  await aT(page, 100);
  await page.keyboard.press("Space");
  await statut(page, "playing");
  await page.keyboard.press("Space");
  await statut(page, "paused");

  await page.keyboard.press("Shift+Tab");
  await page.keyboard.press("ArrowDown");
  await expect(page.getByRole("combobox", { name: "vitesse" })).toHaveValue("2");
  await page.keyboard.press("Shift+Tab");
  await page.keyboard.press("Enter");
  await statut(page, "stepping");
  // Espace active le bouton : il va à la fin du pas, sans lancer la lecture.
  await page.keyboard.press("Space");
  await statut(page, "paused");
  await page.keyboard.press("Shift+Tab");
  await page.keyboard.press("Space");
  await statut(page, "playing");
  await expect(page.getByRole("button", { name: "Pause" })).toBeFocused();
  await page.keyboard.press("Enter");
  await statut(page, "paused");

  const d2 = page.getByRole("link", { name: "d2" });
  await d2.focus();
  await page.keyboard.press("Enter");
  await aT(page, 30000);
  await expect(d2).toHaveAttribute("aria-current", "true");
  const contour = await d2.evaluate((e) => getComputedStyle(e).outlineStyle);
  expect(contour).toBe("solid");
});

test("les raccourcis du navigateur et les onglets gardent leurs touches", async ({ page }) => {
  await ouvrir(page, 30600);
  for (const touche of ["Control+ArrowRight", "Shift+Space"]) await page.keyboard.press(touche);
  await page.getByRole("tab", { name: "Diagramme" }).focus();
  await page.keyboard.press("ArrowRight");
  await aT(page, 30600);
  await statut(page, "paused");
});

test("la barre de temps se clique et se glisse, et la lecture reprend ensuite", async ({ page }) => {
  await page.setViewportSize({ width: 1366, height: 630 });
  await ouvrir(page);
  const b = (await page.getByRole("slider").boundingBox())!;
  const y = b.y + 58;
  await page.getByRole("link", { name: "dTest" }).click();
  await aT(page, 85000);
  await page.mouse.click(b.x + 10, y);
  await aT(page, 0);
  await page.mouse.click(b.x + b.width - 4, y);
  await aT(page, 120000);

  await page.getByRole("link", { name: "d2" }).click();
  await page.keyboard.press("Space");
  await statut(page, "playing");
  await page.mouse.move(b.x + 900, y);
  await page.mouse.down();
  await statut(page, "paused");
  const milieu = Number(await main(page).getAttribute("data-t"));
  await page.mouse.move(b.x + 300, y, { steps: 5 });
  const gauche = Number(await main(page).getAttribute("data-t"));
  expect(gauche).toBeLessThan(milieu);
  await page.mouse.move(b.x + 1000, y, { steps: 5 });
  expect(Number(await main(page).getAttribute("data-t"))).toBeGreaterThan(milieu);
  await page.mouse.up();
  await statut(page, "playing");
});

test("l'adresse suit l'instant en pause, et une adresse changée déplace la page", async ({ page }) => {
  await ouvrir(page, 30600);
  await page.keyboard.press("ArrowLeft");
  await expect(page).toHaveURL(`${adresse}#t=30.55`);
  await page.keyboard.press("Space");
  await statut(page, "playing");
  await page.keyboard.press("Space");
  await statut(page, "paused");
  const t = Math.floor(Number(await main(page).getAttribute("data-t")));
  await expect(page).toHaveURL(`${adresse}#t=${t / 1000}`);
  await page.evaluate(() => {
    location.hash = "t=75.1";
  });
  await aT(page, 75100);
});
