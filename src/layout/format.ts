import type { ModuleId } from "../engine/types.ts";

/** 30600 donne "30,600". */
export const instant = (t: number, decimales = 3) => {
  const unite = 10 ** (3 - decimales);
  return ((Math.floor(t / unite) * unite) / 1000).toFixed(decimales).replace(".", ",");
};
/** 9800 donne "9,8 s". L'espace ne se coupe pas. */
export const duree = (ms: number) => `${String(Math.floor(ms / 10) / 100).replace(".", ",")}\u00A0s`;
export const nomModule = (m: ModuleId) => (m === "S" ? "Serveur" : m);
