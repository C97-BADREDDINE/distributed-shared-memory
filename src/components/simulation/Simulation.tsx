import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { trace } from "../../data/site.ts";
import { MESSAGE_TYPES } from "../../engine/types.ts";
import type { Selection } from "../../layout/inspect.ts";
import { arretsDe, TOUS } from "../../layout/journal.ts";
import type { Filtre } from "../../layout/journal.ts";
import { GAUCHE, PAGE, rangs } from "../../layout/rows.ts";
import { scenesDe } from "../../layout/scene.ts";
import type { Player, PlayerState } from "../../player/player.ts";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "../ui/tabs.tsx";
import { Caption } from "./Caption.tsx";
import { Diagram } from "./Diagram.tsx";
import { Filter } from "./Filter.tsx";
import { Header } from "./Header.tsx";
import { Inspector } from "./Inspector.tsx";
import { Journal, LIGNES } from "./Journal.tsx";
import { Memory } from "./Memory.tsx";
import { u } from "./plan.tsx";
import { Rule, regleDe } from "./Rule.tsx";
import { TimeBar } from "./TimeBar.tsx";

const sceneA = scenesDe(trace);

/** La page à l'instant du lecteur. `hauteur` est celle de la fenêtre, en unités. */
export function Simulation({
  lecteur, etat, hauteur, partir,
}: { lecteur: Player; etat: PlayerState; hauteur: number; /** Avant d'ouvrir Repères. */ partir: () => void }) {
  const { t } = etat;
  const [onglet, setOnglet] = useState("diagramme");
  const [filtre, setFiltre] = useState<Filtre>(TOUS);
  const [selection, setSelection] = useState<Selection | null>(null);
  /** Où était le clavier avant l'inspecteur. */
  const origine = useRef<Element | null>(null);
  const r = useMemo(() => rangs(hauteur), [hauteur]);
  const scene = sceneA(t);
  const groupe = scene.rapide && etat.status === "playing";

  const filtrer = useCallback((f: Filtre) => {
    setFiltre(f);
    lecteur.setStops(arretsDe(trace, LIGNES, f));
  }, [lecteur]);
  const inspecter = useCallback((s: Selection) => {
    const actif = document.activeElement;
    if (!actif?.closest("[data-inspecteur]")) origine.current = actif;
    setSelection(s);
  }, []);
  /** Va à l'instant d'un événement et le décrit. La lecture s'arrête, sinon il serait déjà passé. */
  const ouvrir = useCallback(({ t: instant, n }: { t: number; n: number[] }) => {
    lecteur.pause();
    lecteur.seek(instant);
    inspecter({ genre: "evenements", n });
  }, [lecteur, inspecter]);
  const fermer = useCallback(() => {
    setSelection(null);
    const o = origine.current;
    if (o instanceof HTMLElement || o instanceof SVGElement) o.focus();
  }, []);
  useEffect(() => {
    if (!selection) return;
    const surEchap = (e: KeyboardEvent) => {
      if (e.key === "Escape" && !e.defaultPrevented) fermer();
    };
    addEventListener("keydown", surEchap);
    return () => removeEventListener("keydown", surEchap);
  }, [selection, fermer]);

  const coches = filtre.size;
  return (
    <main
      data-t={t} data-statut={etat.status} className="relative"
      style={{ width: u(PAGE), height: u(hauteur), marginLeft: "max(0px, calc((100% - 1366 * var(--u)) / 2))" }}
    >
      <h1 className="sr-only">Simulation DSM</h1>
      <Header t={t} scene={scene} partir={partir} />
      <Tabs value={onglet} onValueChange={setOnglet}>
        <div className="absolute z-1 text-small" style={{ left: u(GAUCHE), top: u(62) }}>
          <TabsList aria-label="Vue">
            <TabsTrigger value="diagramme">Diagramme</TabsTrigger>
            <TabsTrigger value="journal">Journal</TabsTrigger>
            <TabsTrigger value="filtre">
              {coches === MESSAGE_TYPES.length
                ? "Filtre"
                : `Filtre : ${coches} type${coches > 1 ? "s" : ""} sur ${MESSAGE_TYPES.length}`}
            </TabsTrigger>
          </TabsList>
        </div>
        <TabsContent value="diagramme" tabIndex={-1}>
          <Diagram t={t} rangs={r} filtre={filtre} selection={selection} inspecter={inspecter} />
        </TabsContent>
        <TabsContent value="journal" tabIndex={-1}>
          <Journal scene={scene} rangs={r} filtre={filtre} filtrer={filtrer} selection={selection} ouvrir={ouvrir} />
        </TabsContent>
        <TabsContent value="filtre" tabIndex={-1}>
          <Filter filtre={filtre} filtrer={filtrer} />
        </TabsContent>
      </Tabs>
      <Memory
        scene={scene} rangs={r} regle={regleDe(scene)} trait={onglet === "diagramme"}
        selection={selection} inspecter={inspecter}
      />
      <Caption scene={scene} rangs={r} groupe={groupe} />
      {selection ? (
        <Inspector selection={selection} scene={scene} rangs={r} fermer={fermer} suivre={ouvrir} />
      ) : (
        <Rule scene={scene} rangs={r} groupe={groupe} />
      )}
      <TimeBar lecteur={lecteur} etat={etat} scene={scene} rangs={r} filtre={filtre} />
    </main>
  );
}
