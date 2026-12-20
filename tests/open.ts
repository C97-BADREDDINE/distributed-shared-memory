import { join } from "node:path";
import { pathToFileURL } from "node:url";
import type { Page } from "@playwright/test";

export const dist = join(import.meta.dirname, "..", "dist");
export const adresse = pathToFileURL(join(dist, "index.html")).href;

/** Lance la lecture sans que le temps avance : l'instant affiché reste exactement le même. */
export async function lireSansAvancer(page: Page) {
  await page.evaluate(() => {
    window.requestAnimationFrame = () => 0;
  });
  await page.keyboard.press("Space");
  await page.locator('main[data-statut="playing"]').waitFor();
}

/** Ouvre la page directement à l'instant t, en millisecondes. */
export async function ouvrir(page: Page, t = 0) {
  await page.goto(`${adresse}#t=${t / 1000}`);
  await page.locator(`main[data-t="${t}"]`).waitFor();
}

/** Les 14 instants du plan, section 8.3, en millisecondes. */
export const INSTANTS = [0, 150, 12000, 14000, 20100, 30450, 30575, 30600, 50100, 65000, 75100, 85050, 87300, 87400];
