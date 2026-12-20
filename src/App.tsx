import { Activity, useEffect, useRef, useSyncExternalStore } from "react";
import { lierAdresse, noterInstant, surReperes } from "./address.ts";
import { Reperes } from "./components/reperes/Reperes.tsx";
import { Simulation } from "./components/simulation/Simulation.tsx";
import { captions } from "./data/index.ts";
import { trace } from "./data/site.ts";
import { buildTimeline } from "./engine/timeline.ts";
import { ecouterClavier } from "./keyboard.ts";
import { HAUTEUR_MIN } from "./layout/rows.ts";
import { createPlayer } from "./player/player.ts";

const lecteur = createPlayer(buildTimeline(trace, captions), trace.chapters, {
  now: () => performance.now(),
  nextFrame(suite) {
    const n = requestAnimationFrame(suite);
    return () => cancelAnimationFrame(n);
  },
});
const moinsDeMouvement = matchMedia("(prefers-reduced-motion: reduce)");
const regler = () => lecteur.setReducedMotion(moinsDeMouvement.matches);
moinsDeMouvement.addEventListener("change", regler);
regler();
// Ces écoutes durent autant que la page.
lierAdresse(lecteur);
ecouterClavier(lecteur);

/** Hauteur de la fenêtre en unités. La même formule que --u dans theme.css. */
function hauteurEnUnites(): number {
  const u = Math.max(0.93, Math.min(innerWidth / 1366, innerHeight / HAUTEUR_MIN));
  return Math.max(HAUTEUR_MIN, Math.floor(innerHeight / u));
}
function surTaille(suite: () => void) {
  addEventListener("resize", suite);
  return () => removeEventListener("resize", suite);
}

function surAdresse(suite: () => void) {
  addEventListener("hashchange", suite);
  return () => removeEventListener("hashchange", suite);
}
/** La simulation a-t-elle déjà été montrée ? Sinon la page s'est ouverte sur Repères, et garde le clavier où il est. */
let simulationVue = false;
const partir = () => noterInstant(lecteur);

/** Une seule vue à la fois. La simulation cachée garde son onglet, son filtre et son inspection. */
export function App() {
  const etat = useSyncExternalStore(lecteur.subscribe, lecteur.getState);
  const hauteur = useSyncExternalStore(surTaille, hauteurEnUnites);
  const reperes = useSyncExternalStore(surAdresse, surReperes);
  /** Vrai après un passage par Repères : la simulation reprend alors le clavier sur son lien. */
  const passee = useRef(false);
  useEffect(() => {
    document.title = reperes ? "Le projet – Simulation DSM" : "Simulation DSM";
    if (reperes) {
      passee.current = true;
      return;
    }
    simulationVue = true;
    if (passee.current) {
      scrollTo(0, 0);
      document.querySelector<HTMLElement>("[data-vers-reperes]")!.focus({ preventScroll: true });
    }
  }, [reperes]);
  return (
    <>
      <Activity mode={reperes ? "hidden" : "visible"}>
        <Simulation lecteur={lecteur} etat={etat} hauteur={hauteur} partir={partir} />
      </Activity>
      {reperes && <Reperes t={etat.t} arrivee={simulationVue} />}
    </>
  );
}
