import { expect, test } from "@playwright/test";
import { ouvrir } from "./open.ts";

test("processeur ralenti quatre fois : moins de 5 % d'images en retard", async ({ page }) => {
  await page.setViewportSize({ width: 1366, height: 630 });
  const cdp = await page.context().newCDPSession(page);
  const durees: number[] = [];
  // Lectures rapides, migration, reprise : les passages les plus chargés.
  for (const t of [11000, 30500, 75000]) {
    await ouvrir(page, t);
    await cdp.send("Emulation.setCPUThrottlingRate", { rate: 4 });
    await page.keyboard.press("Space");
    durees.push(
      ...(await page.evaluate(
        () =>
          new Promise<number[]>((fin) => {
            const r: number[] = [];
            let avant = 0;
            const image = (maintenant: number) => {
              if (avant) r.push(maintenant - avant);
              avant = maintenant;
              if (r.length < 240) requestAnimationFrame(image);
              else fin(r);
            };
            requestAnimationFrame(image);
          }),
      )),
    );
    await expect(page.locator("main")).toHaveAttribute("data-statut", "playing");
    await cdp.send("Emulation.setCPUThrottlingRate", { rate: 1 });
    await page.keyboard.press("Space");
  }
  const normale = durees.toSorted((a, b) => a - b)[durees.length >> 1]!;
  const retard = durees.filter((d) => d > 25).length / durees.length;
  console.log(`image médiane ${normale.toFixed(1)} ms, en retard ${(retard * 100).toFixed(1)} %, la pire ${Math.max(...durees).toFixed(0)} ms`);
  expect(normale).toBeLessThan(18);
  expect(retard).toBeLessThan(0.05);
});
