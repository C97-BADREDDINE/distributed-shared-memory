import { surReperes } from "./address.ts";
import { trace } from "./data/site.ts";
import type { Player } from "./player/player.ts";

/** Touches de toute la page. Ni lettre ni chiffre : ils serviraient aux outils d'assistance. */
export function ecouterClavier(lecteur: Player): () => void {
  const actions: Record<string, () => void> = {
    " ": lecteur.toggle,
    ArrowLeft: lecteur.stepBack,
    ArrowRight: lecteur.stepForward,
    PageUp: lecteur.previousChapter,
    PageDown: lecteur.nextChapter,
    Home: () => lecteur.seek(0),
    End: () => lecteur.seek(trace.end),
  };
  const surTouche = (e: KeyboardEvent) => {
    // Repères défile : ses touches sont celles du navigateur.
    if (surReperes()) return;
    const action = Object.hasOwn(actions, e.key) ? actions[e.key] : undefined;
    if (!action || e.defaultPrevented || e.ctrlKey || e.altKey || e.metaKey || e.shiftKey) return;
    const cible = e.target instanceof Element ? e.target : document.body;
    // Un contrôle garde les touches dont il se sert lui-même.
    if (cible.closest("select, [role=tablist]")) return;
    if (e.key === " " && cible.closest("button, [role=checkbox]")) return;
    e.preventDefault();
    // Espace maintenu ne fait pas clignoter la lecture.
    if (e.key === " " && e.repeat) return;
    action();
  };
  addEventListener("keydown", surTouche);
  return () => removeEventListener("keydown", surTouche);
}
