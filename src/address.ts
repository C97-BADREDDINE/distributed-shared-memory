import { trace } from "./data/site.ts";
import type { Player } from "./player/player.ts";

const DELAI_MS = 150;

/** La page Repères a sa propre adresse. */
export const surReperes = () => location.hash === "#reperes";
const adresseActuelle = (lecteur: Player) => `#t=${Math.floor(lecteur.getState().t) / 1000}`;

/** Avant de partir vers Repères : le bouton Retour du navigateur ramènera à l'instant quitté. */
export function noterInstant(lecteur: Player) {
  lecteur.pause();
  history.replaceState(null, "", adresseActuelle(lecteur));
}

/** Instant demandé par l'adresse, "#t=30.6". Un instant inconnu ouvre 0 s. */
function lire(): number {
  const m = /^#t=(\d{1,3}(?:\.\d{1,3})?)$/.exec(location.hash);
  const t = m ? Math.round(Number(m[1]) * 1000) : 0;
  return t <= trace.end ? t : 0;
}

/** Ouvre l'instant de l'adresse, puis l'adresse suit l'instant chaque fois que la lecture s'arrête. */
export function lierAdresse(lecteur: Player): () => void {
  let connue = location.hash;
  let attente = 0;
  let quittee = false;
  const aller = () => {
    connue = location.hash;
    lecteur.pause();
    const revient = quittee;
    quittee = surReperes();
    // Au retour de Repères, l'instant quitté est encore là, même au milieu d'un trajet.
    if (quittee || (revient && location.hash === adresseActuelle(lecteur))) return;
    lecteur.seek(lire());
  };
  aller();
  const ecrire = () => {
    const voulue = adresseActuelle(lecteur);
    // L'adresse vient d'être changée à la main : hashchange arrive, ne pas l'effacer.
    if (surReperes() || lecteur.getState().status !== "paused" || location.hash !== connue || voulue === connue) return;
    history.replaceState(null, "", voulue);
    connue = location.hash;
  };
  // Un glissement ne réécrit pas l'adresse à chaque image.
  const arreter = lecteur.subscribe(() => {
    clearTimeout(attente);
    if (lecteur.getState().status === "paused") attente = window.setTimeout(ecrire, DELAI_MS);
  });
  addEventListener("hashchange", aller);
  return () => {
    clearTimeout(attente);
    arreter();
    removeEventListener("hashchange", aller);
  };
}
