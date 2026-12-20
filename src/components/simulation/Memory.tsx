import { memo, useState } from "react";
import type { KeyboardEvent } from "react";
import { trace } from "../../data/site.ts";
import { eventsUpTo, stateAfter } from "../../engine/state.ts";
import { MODULES, NODES } from "../../engine/types.ts";
import type { CaseState, RuleId } from "../../engine/types.ts";
import type { Selection } from "../../layout/inspect.ts";
import { CASE_LARGEUR, caseX, ENTETE_Y, HAUT, MAINTENANT, PAGE, suites } from "../../layout/rows.ts";
import type { Rangs } from "../../layout/rows.ts";
import type { Scene } from "../../layout/scene.ts";
import { Cell } from "./Cell.tsx";
import type { Aspect } from "./Cell.tsx";
import { ENCRE, GRIS, PALE, PAPIER, Plan, Texte, TRAIT } from "./plan.tsx";

const CASES = Array.from({ length: 24 }, (_, c) => c);
const K = trace.params.K!;
const SOMMET = 66;

function aspectDe(k: CaseState, enPanne: boolean): Aspect {
  if (k.state === "INVALID") return k.replicaData === null ? "INVALID" : "REPLIQUE";
  return enPanne ? "EN_PANNE" : k.state;
}
function nomDeCase(place: string, aspect: Aspect, valeur: number | undefined): string {
  if (aspect === "INVALID") return `${place} : INVALID`;
  const etat = { REPLIQUE: "réplique", EN_PANNE: "en panne" }[aspect as string] ?? aspect;
  return `${place} : ${etat}, valeur ${valeur}`;
}
/** Compteur du propriétaire, à partir du deuxième accès de suite. */
const compteurDe = (k: CaseState) =>
  k.state === "OWNER" && k.consec[1] >= 2 && k.consec[1] < K ? `${k.consec[1]}/${K}` : null;

/** Place dans la grille : rang (Serveur, N1 à N6), puis 0 pour le nom et c + 1 pour la case c. */
type Place = [rang: number, colonne: number];
const selectionDe = ([r, c]: Place): Selection => {
  const m = MODULES[r]!;
  if (m === "S") return { genre: "serveur" };
  return c ? { genre: "cellule", noeud: m, c: c - 1 } : { genre: "noeud", noeud: m };
};
const placeDe = (s: Selection | null): Place | null =>
  s === null || s.genre === "evenements"
    ? null
    : s.genre === "serveur" ? [0, 0] : [MODULES.indexOf(s.noeud), s.genre === "cellule" ? s.c + 1 : 0];

/** Annuaire et mémoire des six nœuds. Redessinée seulement quand la scène ou l'inspection change. */
export const Memory = memo(function Memory({
  scene, rangs, regle, trait, selection, inspecter,
}: {
  scene: Scene; rangs: Rangs; regle: RuleId | null;
  /** Le trait « maintenant » n'a de sens qu'à côté du diagramme. */
  trait: boolean;
  selection: Selection | null; inspecter: (s: Selection) => void;
}) {
  const [active, setActive] = useState<Place>([0, 0]);
  const etat = stateAfter(trace, scene.pas ? eventsUpTo(trace, scene.pas.t) : 0);
  const { y, cellule, bas } = rangs;
  const inspectee = placeDe(selection);

  /** Ce qui rend une place cliquable, et atteignable avec les flèches. */
  const place = (r: number, c: number, nom: string) => ({
    "data-place": `${r} ${c}`,
    role: c ? "gridcell" : "rowheader",
    "aria-label": nom,
    "aria-selected": inspectee?.[0] === r && inspectee[1] === c,
    tabIndex: active[0] === r && active[1] === c ? 0 : -1,
    className: "cursor-pointer",
    onClick: () => inspecter(selectionDe([r, c])),
    onFocus: () => setActive([r, c]),
  });
  const surTouche = (e: KeyboardEvent<SVGSVGElement>) => {
    const pas = { ArrowUp: [-1, 0], ArrowDown: [1, 0], ArrowLeft: [0, -1], ArrowRight: [0, 1] }[e.key];
    if (e.ctrlKey || e.altKey || e.metaKey || e.shiftKey) return;
    if (e.key === "Enter") inspecter(selectionDe(active));
    else if (pas) {
      const r = Math.min(MODULES.length - 1, Math.max(0, active[0] + pas[0]!));
      const c = Math.min(CASES.length, Math.max(0, active[1] + pas[1]!));
      e.currentTarget.querySelector<SVGGElement>(`[data-place="${r} ${c}"]`)!.focus();
    } else return;
    e.preventDefault();
  };
  const zoneNom = (r: number) => ({ x: MAINTENANT + 4, y: y[MODULES[r]!] - cellule / 2, width: 70, height: cellule });
  const zoneCase = (r: number, c: number) => ({
    x: caseX(c) - CASE_LARGEUR / 2, y: y[MODULES[r]!] - cellule / 2, width: CASE_LARGEUR, height: cellule,
  });
  const cadre = inspectee && (inspectee[1] ? zoneCase(inspectee[0], inspectee[1] - 1) : zoneNom(inspectee[0]));

  return (
    <Plan
      x={MAINTENANT} y={SOMMET} w={PAGE - MAINTENANT} h={bas + 4 - SOMMET} role="grid"
      titre="Mémoire partagée : annuaire et nœuds" onKeyDown={surTouche}
    >
      {regle &&
        suites(scene.cases).map(([a, b]) => (
          <rect
            key={a} x={caseX(a) - 17.5} y={HAUT + 2} width={caseX(b) - caseX(a) + 35} height={bas - HAUT - 2}
            fill={PALE[regle]}
          />
        ))}
      {trait && <rect x={MAINTENANT} y={HAUT + 2} width={2.5} height={bas - HAUT - 2} fill={ENCRE} />}
      {trait && <Texte x={MAINTENANT + 5} y={77}>maintenant</Texte>}
      {NODES.map((n, i) => (
        <Texte key={n} x={(caseX(4 * i) + caseX(4 * i + 3)) / 2} y={77} textAnchor="middle" fill={GRIS}>
          cases de {n}
        </Texte>
      ))}
      {CASES.map((c) => (
        <Texte key={c} x={caseX(c)} y={ENTETE_Y} mono gras={regle !== null && scene.cases.includes(c)} textAnchor="middle">
          {c}
        </Texte>
      ))}

      <g role="row">
        <g {...place(0, 0, "Serveur")}>
          <rect {...zoneNom(0)} fill="transparent" />
          <Texte x={450} y={y.S - 7} gras taille={16}>Serveur</Texte>
          <Texte x={450} y={y.S + 9} fill={GRIS}>annuaire</Texte>
        </g>
        {etat.server.annuaire.map(([proprietaire, epoque], c) => (
          <g key={c} data-annuaire={c} {...place(0, c + 1, `annuaire, case ${c} : N${proprietaire}, epoch ${epoque}`)}>
            <rect {...zoneCase(0, c)} fill="transparent" />
            <Texte x={caseX(c)} y={epoque ? y.S - 7.5 : y.S} mono textAnchor="middle">N{proprietaire}</Texte>
            {epoque > 0 && <Texte x={caseX(c)} y={y.S + 8} mono gras textAnchor="middle">e{epoque}</Texte>}
          </g>
        ))}
      </g>

      {NODES.map((n, i) => {
        const r = i + 1;
        const { isCrashed, cases } = etat.nodes[n];
        return (
          <g key={n} role="row">
            <g {...place(r, 0, isCrashed ? `${n}, en panne` : n)}>
              <rect {...zoneNom(r)} fill="transparent" />
              <Texte x={450} y={isCrashed ? y[n] - 8 : y[n]} gras taille={20} fill={isCrashed ? GRIS : ENCRE}>{n}</Texte>
              {isCrashed && <Texte x={450} y={y[n] + 9}>en panne</Texte>}
            </g>
            {cases.map((k, c) => {
              const aspect = aspectDe(k, isCrashed);
              const valeur = aspect === "INVALID" ? undefined : aspect === "REPLIQUE" ? k.replicaData! : k.data;
              return (
                <g
                  key={c} data-cellule={`${n} ${c}`} data-aspect={aspect}
                  {...place(r, c + 1, nomDeCase(`${n}, case ${c}`, aspect, valeur))}
                >
                  <rect {...zoneCase(r, c)} fill="transparent" />
                  <Cell
                    aspect={aspect} x={caseX(c)} y={y[n]} w={CASE_LARGEUR} h={cellule}
                    valeur={valeur} compteur={compteurDe(k)}
                  />
                </g>
              );
            })}
          </g>
        );
      })}

      {regle &&
        scene.changees.flatMap(({ module, cases }) =>
          suites(cases).map(([a, b]) => (
            <rect
              key={`${module}${a}`} data-change={`${module} ${a}..${b}`}
              x={caseX(a) - 18.5} y={y[module] - cellule / 2 - 2.5}
              width={caseX(b) - caseX(a) + 37} height={cellule + 5}
              fill="none" stroke={TRAIT[regle]} strokeWidth={4}
            />
          )),
        )}
      {cadre && (
        <g data-cadre="" fill="none" className="pointer-events-none">
          <rect x={cadre.x - 1.5} y={cadre.y - 1.5} width={cadre.width + 3} height={cadre.height + 3} stroke={PAPIER} strokeWidth={3} />
          <rect x={cadre.x - 4} y={cadre.y - 4} width={cadre.width + 8} height={cadre.height + 8} stroke={ENCRE} strokeWidth={2.5} />
        </g>
      )}
    </Plan>
  );
});
