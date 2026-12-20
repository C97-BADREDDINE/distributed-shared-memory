import { memo, useEffect, useRef } from "react";
import { trace } from "../../data/site.ts";
import { eventsUpTo, stateAfter } from "../../engine/state.ts";
import { decrire } from "../../layout/inspect.ts";
import type { Description, Selection } from "../../layout/inspect.ts";
import { DROITE, REGLE_X } from "../../layout/rows.ts";
import type { Rangs } from "../../layout/rows.ts";
import type { Scene } from "../../layout/scene.ts";
import { Button } from "../ui/button.tsx";
import { u } from "./plan.tsx";

/** Hauteur d'une ligne du programme, et de ce qui la précède. */
const LIGNE = 17.5;
const AVANT_LIGNES = 76;

type Cause = NonNullable<Description["cause"]>;

/** Prend la place de la règle, sans rien couvrir d'autre. */
export const Inspector = memo(function Inspector({
  selection, scene, rangs, fermer, suivre,
}: { selection: Selection; scene: Scene; rangs: Rangs; fermer: () => void; suivre: (c: Cause) => void }) {
  const etat = stateAfter(trace, scene.pas ? eventsUpTo(trace, scene.pas.t) : 0);
  const { titre, precision, champs, colonnes, cause, lignes } = decrire(trace, etat, selection);
  // Un nombre entier de lignes : aucune n'est coupée.
  const place = Math.max(1, Math.floor((rangs.barre - rangs.legende - 5 - AVANT_LIGNES) / LIGNE)) * LIGNE;
  const bouton = useRef<HTMLButtonElement>(null);
  const suivie = useRef(false);
  useEffect(() => {
    // La cause suivie n'a pas toujours de cause elle-même : le clavier ne doit pas se perdre.
    if (suivie.current && !cause) bouton.current?.focus();
    suivie.current = false;
  });
  return (
    <section
      aria-label="Inspecteur" data-inspecteur="" className="absolute flex flex-col"
      style={{ left: u(REGLE_X), top: u(rangs.legende + 3), width: u(DROITE - REGLE_X), height: u(rangs.barre - rangs.legende - 5) }}
    >
      <div className="flex items-baseline gap-12 leading-[1.2]">
        <h2 className="text-rule font-bold">{titre}</h2>
        <span data-precision="" className="font-mono text-small">{precision}</span>
        <Button ref={bouton} variant="link" className="ml-auto text-small" onClick={fermer}>Fermer</Button>
      </div>
      <dl
        className={
          colonnes === 3
            ? "grid grid-cols-[calc(174*var(--u))_calc(186*var(--u))_1fr] gap-y-4 text-small"
            : "grid gap-y-3 text-small"
        }
      >
        {champs.map((c) => (
          <div key={c.nom} className={`flex gap-6 whitespace-nowrap ${c.nom === "pendingWrites" ? "col-span-2" : ""}`}>
            <dt className={`font-mono text-ink-3 ${colonnes === 1 ? "w-130" : ""}`}>{c.nom}</dt>
            <dd data-champ={c.nom} className="font-bold">{c.valeur}</dd>
          </div>
        ))}
      </dl>
      {cause && (
        <p className="flex items-center gap-6 text-small">
          <span className="font-mono text-ink-3">cause</span>
          <Button
            variant="link" data-cause="" className="font-bold"
            onClick={() => {
              suivie.current = true;
              suivre(cause);
            }}
          >
            {cause.texte}
          </Button>
        </p>
      )}
      {lignes && (
        <div
          data-lignes="" tabIndex={lignes.length > 1 ? 0 : undefined} role="group" aria-label="Lignes affichées par le programme"
          style={{ maxHeight: u(place) }}
          className="overflow-y-auto font-mono text-small leading-[1.25] text-ink-2 [scrollbar-width:thin]"
        >
          {lignes.length ? lignes.map((l, i) => <p key={i}>{l}</p>) : <p className="font-sans">Le programme n'affiche rien à cet événement.</p>}
        </div>
      )}
    </section>
  );
});
