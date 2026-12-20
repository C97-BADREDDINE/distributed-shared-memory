import { expect, test } from "@playwright/test";
import type { Page } from "@playwright/test";
import { loadTrace } from "../src/data/index.ts";
import { stateAt } from "../src/engine/state.ts";
import { NODES } from "../src/engine/types.ts";
import type { CaseState } from "../src/engine/types.ts";
import { INSTANTS, ouvrir } from "./open.ts";

const trace = loadTrace();
const aT = (page: Page, t: number) => expect(page.locator("main")).toHaveAttribute("data-t", String(t));
const onglet = (page: Page, name: string | RegExp) => page.getByRole("tab", { name }).click();
const inspecteur = (page: Page) => page.getByRole("region", { name: "Inspecteur" });
async function cocherSeulement(page: Page, ...types: string[]) {
  await onglet(page, /^Filtre/);
  await page.getByRole("button", { name: "Tout décocher" }).click();
  for (const t of types) await page.getByRole("checkbox", { name: new RegExp(`^${t},`) }).click();
}

/** Clique dans la page chaque élément visé, et rend ce que dit l'inspecteur, avec ses débordements. */
function inspecterTous(page: Page, cibles: string, instants: number[]) {
  return page.evaluate(async ({ cibles, instants }) => {
    const r: Record<string, string> = {};
    const fautes: string[] = [];
    for (const t of instants) {
      if (document.querySelector<HTMLElement>("main")!.dataset.t !== String(t)) {
        const change = new Promise((suite) => addEventListener("hashchange", suite, { once: true }));
        location.hash = `t=${t / 1000}`;
        await change;
      }
      for (let i = 0, n = document.querySelectorAll(cibles).length; i < n; i++) {
        document.querySelectorAll(cibles)[i]!.dispatchEvent(new MouseEvent("click", { bubbles: true }));
        for (let k = 0; k < 4; k++) await new Promise<void>((suite) => queueMicrotask(suite));
        const bloc = document.querySelector("[data-inspecteur]")!;
        const titre = `${bloc.querySelector("h2")!.textContent} ${bloc.querySelector("[data-precision]")!.textContent}`;
        const champs = [...bloc.querySelectorAll("[data-champ]")].map((c) => `${(c as HTMLElement).dataset.champ} ${c.textContent}`);
        const cle = `${document.querySelector<HTMLElement>("main")!.dataset.t} ${titre}`;
        r[cle] = champs.join(" | ");

        const b = bloc.getBoundingClientRect();
        const textes = [...bloc.querySelectorAll("h2, [data-precision], dt, dd, button, [data-lignes] p")].map((e) => ({ e, r: e.getBoundingClientRect() }));
        for (const x of textes) if (x.r.right > b.right + 0.5) fautes.push(`${cle} : « ${x.e.textContent} » sort à droite`);
        const dans = textes.filter((x) => !x.e.closest("[data-lignes]"));
        dans.forEach((x, j) => {
          if (x.r.bottom > b.bottom + 1) fautes.push(`${cle} : « ${x.e.textContent} » sort en bas`);
          for (const y of dans.slice(j + 1)) {
            const marge = 3;
            if (x.r.left < y.r.right && y.r.left < x.r.right && x.r.top < y.r.bottom - marge && y.r.top < x.r.bottom - marge) {
              fautes.push(`${cle} : « ${x.e.textContent} » touche « ${y.e.textContent} »`);
            }
          }
        });
        const lignes = bloc.querySelector("[data-lignes]");
        const barre = document.querySelector("[aria-label='Chapitres et silences']")!.getBoundingClientRect();
        if (lignes && lignes.getBoundingClientRect().bottom > barre.top) fautes.push(`${cle} : les lignes touchent la barre`);
      }
    }
    return { r, fautes };
  }, { cibles, instants });
}

test.beforeEach(async ({ page }) => {
  await page.setViewportSize({ width: 1366, height: 630 });
});

test("l'inspecteur dit l'état du moteur, pour les 144 cases aux 14 instants", async ({ page }) => {
  test.setTimeout(120_000);
  await ouvrir(page);
  const N = (n: number) => `N${n}`;
  const dire = (k: CaseState) => {
    const p = k.pendingWrites;
    const attendus = p?.remainingAcks.join() === "1,2,3,4" ? "N1 à N4" : p?.remainingAcks.map(N).join(", ");
    return [
      `data ${k.data}`,
      `copyset {${k.copyset.map(N).join(", ")}}`,
      `consec ${k.consec[0] === -1 ? "aucun" : `${k.consec[1]}/5 (N${k.consec[0]})`}`,
      `ownerHint ${k.ownerHint[0] === -1 ? "aucun" : `N${k.ownerHint[0]}, epoch ${k.ownerHint[1]}`}`,
      `redirectTarget ${k.redirectTarget === -1 ? "aucun" : N(k.redirectTarget)}`,
      `waitQueue ${k.waitQueue || "vide"}`,
      `replicaData ${k.replicaData ?? "aucune"}`,
      `pendingWrites ${p ? `${p.newValue}, ${p.requesterId === -1 ? "sans demandeur" : `pour N${p.requesterId}`}, attend ${attendus}` : "aucune"}`,
    ].join(" | ");
  };
  // 75,05 et 87,25 s s'ajoutent : ce sont les pendingWrites les plus longues.
  const instants = [...INSTANTS, 75050, 87250].sort((a, b) => a - b);
  const attendu: Record<string, string> = {};
  for (const t of instants) {
    const etat = stateAt(trace, t);
    for (const n of NODES) {
      etat.nodes[n].cases.forEach((k, c) => {
        attendu[`${t} ${n}, case ${c} ${k.state}, epoch ${k.epoch}`] = dire(k);
      });
    }
  }
  expect(Object.keys(attendu)).toHaveLength(144 * 16);
  const { r, fautes } = await inspecterTous(page, "[data-cellule]", instants);
  expect(r).toEqual(attendu);
  expect(fautes).toEqual([]);
});

test("nœuds et Serveur : isCrashed, cases, currentOp, nodeAlive, pongReceived", async ({ page }) => {
  await ouvrir(page);
  const { r, fautes } = await inspecterTous(page, "[role=rowheader]", [0, 30550, 75050, 86000, 87250]);
  expect(fautes).toEqual([]);
  expect(Object.keys(r)).toHaveLength(35);
  expect(r["86000 N2 isCrashed non"]).toBe("possède 4 à 7 | copies valides aucune | currentOp lecture de la case 17, WAIT_DATA, demandée à N5, ttl 3");
  expect(r["86000 N5 isCrashed oui"]).toContain("possède 16 à 19");
  expect(r["30550 N6 isCrashed non"]).toContain("possède 21 à 23 | en cours 20 (MIGRATING)");
  expect(r["75050 N6 isCrashed non"]).toContain("en cours 16 à 19 (PENDING_INVALIDATION)");
  expect(r["86000 Serveur "]).toBe("nodeAlive N1, N2, N3, N4, N6 | pongReceived N1, N2, N3, N4, N6 | replicatedNode N5, secouru par backupNode N6");
  expect(r["0 Serveur "]).toContain("pongReceived aucun");
});

test("les 128 lignes du journal mènent à leur instant, et rien ne déborde", async ({ page }) => {
  await ouvrir(page);
  await onglet(page, "Journal");
  await expect(page.getByRole("row", { name: /^\d/ })).toHaveCount(128);
  const mesurer = () => page.evaluate(() => {
    const boite = document.querySelector("[aria-label^='Journal']")!.parentElement!;
    // Place de la barre de défilement, que le navigateur de test ne dessine pas.
    const limite = boite.getBoundingClientRect().right - 12;
    const u = document.querySelector("main")!.getBoundingClientRect().width / 1352;
    return [...boite.querySelectorAll("[role=row]")].flatMap((l) => {
      const fautes: string[] = [];
      const cases = [...l.children].map((c) => ({ c, r: c.getBoundingClientRect() }));
      if (cases.at(-1)!.r.right > limite) fautes.push(`${l.textContent} sort de ${cases.at(-1)!.r.right - limite}`);
      for (const { c } of cases) if (c.scrollWidth > c.clientWidth + 1) fautes.push(`${l.textContent} : « ${c.textContent} » est trop large`);
      const barre = l.querySelector("[data-barre]");
      if (barre && Math.abs(barre.getBoundingClientRect().width - 4 * u) > 0.1) fautes.push(`${l.textContent} : barre écrasée`);
      return fautes;
    });
  });
  // Chaque instant met d'autres lignes en gras, donc plus larges.
  for (const t of [0, 150, 200, 30750, 70050, 75000, 75050, 75100, 75150, 87300]) {
    await page.evaluate((s) => (location.hash = `t=${s}`), t / 1000);
    await aT(page, t);
    expect(await mesurer()).toEqual([]);
  }
  const { r, fautes } = await inspecterTous(page, "[aria-label^='Journal'] [role=row]", [87300]);
  expect(fautes).toEqual([]);
  expect(Object.keys(r)).toHaveLength(128);
  // La page est allée à l'instant de chaque ligne.
  for (const [cle, champs] of Object.entries(r)) {
    const t = `${(Number(cle.split(" ")[0]) / 1000).toFixed(3).replace(".", ",")} s`;
    expect(champs).toMatch(new RegExp(`(reçu|instant) ${t}`));
  }
});

test("filtre : 34 messages, flèches grises sans nom, traits pâles, pas sautés", async ({ page }) => {
  await ouvrir(page, 87300);
  await cocherSeulement(page, "INVALIDATE", "INVALIDATE_ACK");
  await expect(page.getByText("34 messages sur 168")).toBeVisible();
  await onglet(page, "Diagramme");
  await expect(page.getByRole("tab", { name: "Filtre : 2 types sur 18" })).toBeVisible();
  await expect(page.locator("[data-nom]")).toHaveText(["INVALIDATE(17)"]);
  await expect(page.locator("[data-fleche][data-cochee=true]")).toHaveCount(1);
  await expect(page.locator("[data-fleche][data-cochee=false]")).toHaveCount(2);
  await expect(page.locator("[data-trait=coche]")).toHaveCount(4);
  await expect(page.locator("[data-trait=pale]")).toHaveCount(113);
  await page.keyboard.press("Control+Home");
  await page.locator("[data-legende]").click();
  for (const t of [87000, 85000, 75150, 75100, 75000]) {
    await page.getByRole("button", { name: "Étape précédente" }).click();
    await aT(page, t);
  }
  await onglet(page, "Journal");
  // Quatre lignes de messages, dix de temporisateurs.
  await expect(page.getByRole("row", { name: /^\d/ })).toHaveCount(14);
  await onglet(page, /^Filtre/);
  await page.getByRole("button", { name: "Tout cocher" }).click();
  await expect(page.getByRole("tab", { name: "Filtre", exact: true })).toBeVisible();
  await page.getByRole("button", { name: "Étape suivante" }).click();
  await page.getByRole("button", { name: "Étape suivante" }).click();
  await aT(page, 75050);
});

test("aucun type coché : le journal le dit et propose de tout cocher", async ({ page }) => {
  await ouvrir(page, 30600);
  await cocherSeulement(page);
  await expect(page.getByText("Aucun type coché")).toBeVisible();
  await expect(page.getByRole("tab", { name: "Filtre : 0 type sur 18" })).toBeVisible();
  await onglet(page, "Journal");
  await expect(page.getByText("Aucun type coché")).toBeVisible();
  await page.getByRole("button", { name: "Tout cocher" }).click();
  await expect(page.getByRole("row", { name: /^\d/ })).toHaveCount(128);
});

test("la lecture continue montre tout, même filtrée", async ({ page }) => {
  // Juste après le repos de 30,55 s, long de 5,5 s : le pas décoché de 30,6 s est à 0,8 s.
  await ouvrir(page, 30560);
  await cocherSeulement(page, "PING");
  await onglet(page, "Diagramme");
  await page.getByRole("button", { name: "Lecture" }).click();
  await expect(page.locator("main")).toHaveAttribute("data-t", "30600");
});

test("clavier : grille de la mémoire, inspection, Échap rend la place", async ({ page }) => {
  await ouvrir(page, 30600);
  await page.getByRole("rowheader", { name: "Serveur" }).focus();
  for (let i = 0; i < 3; i++) await page.keyboard.press("ArrowDown");
  await expect(page.getByRole("rowheader", { name: "N3" })).toBeFocused();
  for (let i = 0; i < 21; i++) await page.keyboard.press("ArrowRight");
  const cellule = page.getByRole("gridcell", { name: "N3, case 20 : OWNER, valeur 1" });
  await expect(cellule).toBeFocused();
  await aT(page, 30600);
  await page.keyboard.press("Enter");
  await expect(inspecteur(page)).toContainText("N3, case 20");
  await expect(cellule).toHaveAttribute("aria-selected", "true");
  await expect(page.locator("[data-regle]")).toHaveCount(0);
  await page.keyboard.press("Tab");
  await expect(page.getByRole("button", { name: "Fermer" })).toBeFocused();
  await page.keyboard.press("Escape");
  await expect(inspecteur(page)).toHaveCount(0);
  await expect(cellule).toBeFocused();
  await expect(page.locator("[data-regle]")).toBeVisible();
  // L'inspecteur suit l'instant : après le pas précédent, la même case n'est plus propriétaire.
  await page.keyboard.press("Enter");
  await page.getByRole("button", { name: "Étape précédente" }).click();
  await expect(inspecteur(page)).toContainText("VALID_CACHE");
});

test("clavier : lignes du journal, cause suivie puis fermée", async ({ page }) => {
  await ouvrir(page, 87300);
  await onglet(page, "Journal");
  await page.keyboard.press("Tab");
  const courante = page.locator("[role=row][aria-current=time]");
  await expect(courante).toBeFocused();
  await expect(courante).toBeInViewport();
  await page.keyboard.press("ArrowDown");
  await page.keyboard.press("Enter");
  await aT(page, 87350);
  await expect(inspecteur(page)).toContainText("INVALIDATE_ACK(17)");
  await page.getByRole("button", { name: "INVALIDATE(17) de N6, n° 177" }).press("Enter");
  await aT(page, 87300);
  await expect(inspecteur(page)).toContainText("n° 177");
  await page.keyboard.press("Escape");
  await expect(page.getByRole("row", { name: /INVALIDATE_ACK\(17\)/ })).toBeFocused();
});

test("souris : flèche, nom de message et message ignoré", async ({ page }) => {
  await ouvrir(page, 85050);
  await page.locator("[data-nom='READ_REQ(17)']").click();
  await expect(inspecteur(page)).toContainText("85,050 s, ignoré");
  await expect(page.locator("[data-choisie]")).toHaveCount(1);
  await page.getByRole("button", { name: "Fermer" }).click();
  // Une flèche passée reste cliquable, sans changer d'instant.
  await ouvrir(page, 75150);
  await page.locator("[data-fleche='INVALIDATE N6 N4']").click({ force: true });
  await expect(inspecteur(page)).toContainText("INVALIDATE(16..19)");
  await aT(page, 75150);
});

const VUES: [string, number, (page: Page) => Promise<void>][] = [
  ["journal", 30450, async (page) => {
    await onglet(page, "Journal");
    await page.locator("[data-cellule='N6 20']").click();
  }],
  ["reprise", 75100, async (page) => {
    await onglet(page, "Journal");
    await page.locator("[role=row][aria-current=time]").click();
  }],
  ["filtre", 87300, async (page) => {
    await cocherSeulement(page, "INVALIDATE", "INVALIDATE_ACK");
    await page.getByRole("rowheader", { name: "N2" }).click();
  }],
  ["diagramme-filtre", 87300, async (page) => {
    await cocherSeulement(page, "INVALIDATE", "INVALIDATE_ACK");
    await onglet(page, "Diagramme");
    await page.locator("[data-nom='INVALIDATE(17)']").click();
  }],
];
for (const [nom, t, preparer] of VUES) {
  test(`image de référence : ${nom}`, async ({ page }) => {
    await ouvrir(page, t);
    await preparer(page);
    await expect(page).toHaveScreenshot(`exploration-${nom}.png`);
  });
}
