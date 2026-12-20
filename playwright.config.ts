import { defineConfig } from "@playwright/test";

// Edge installé sur cet ordinateur : aucun navigateur n'est téléchargé.
export default defineConfig({
  testDir: "tests",
  projects: [
    { name: "pages", testMatch: "*.spec.ts", testIgnore: "fluidity.spec.ts" },
    // Mesure de fluidité : seule, quand tous les autres tests sont finis.
    { name: "mesure", testMatch: "fluidity.spec.ts", dependencies: ["pages"] },
  ],
  fullyParallel: true,
  forbidOnly: true,
  outputDir: "test-results",
  reporter: "list",
  // Images de référence, comparables seulement sur l'ordinateur qui les a faites.
  snapshotPathTemplate: "tests/references/{arg}{ext}",
  use: { channel: "msedge" },
});
