import { memo, useEffect, useRef, useState } from "react";
import type { KeyboardEvent, ReactNode } from "react";
import { trace } from "../../data/site.ts";
import { instant } from "../../layout/format.ts";
import type { Selection } from "../../layout/inspect.ts";
import { journalDe, TOUS, visible } from "../../layout/journal.ts";
import type { Filtre, Ligne } from "../../layout/journal.ts";
import { GAUCHE, MAINTENANT } from "../../layout/rows.ts";
import type { Rangs } from "../../layout/rows.ts";
import type { Scene } from "../../layout/scene.ts";
import { Arrow } from "../arrow.tsx";
import { Button } from "../ui/button.tsx";
import { Table, TableBody, TableCell, TableRow } from "../ui/table.tsx";
import { PALE, TRAIT, u } from "./plan.tsx";

export const LIGNES = journalDe(trace);
const HAUT = 92;

/** Tous les événements, dans l'ordre. Une ligne mène à son instant et ouvre l'inspecteur. */
export const Journal = memo(function Journal({
  scene, rangs, filtre, filtrer, selection, ouvrir,
}: {
  scene: Scene; rangs: Rangs; filtre: Filtre; filtrer: (f: Filtre) => void;
  selection: Selection | null; ouvrir: (l: Ligne) => void;
}) {
  const boite = useRef<HTMLDivElement>(null);
  const choisie = useRef(false);
  const lignes = LIGNES.filter((l) => visible(l, filtre));
  const t = scene.pas?.t ?? 0;
  // Pendant un silence, la dernière ligne passée n'arrive plus : elle n'est pas surlignée.
  const courante = (l: Ligne) => !scene.silence && l.t === t;
  const derniere = Math.max(0, lignes.findLastIndex((l) => l.t <= t));
  const [active, setActive] = useState<number | null>(null);
  const arret = Math.min(active ?? derniere, lignes.length - 1);

  useEffect(() => {
    const b = boite.current;
    const ligne = b?.querySelectorAll<HTMLElement>("[role=row]")[derniere];
    // Une ligne choisie à la souris ou au clavier ne s'échappe pas sous le pointeur.
    if (!b || !ligne || choisie.current) {
      choisie.current = false;
      return;
    }
    b.scrollTop = ligne.offsetTop - (b.clientHeight - ligne.offsetHeight) / 2;
  }, [derniere, filtre, rangs]);

  if (filtre.size === 0) {
    return (
      <p className="absolute flex items-center gap-22 text-small" style={{ left: u(GAUCHE), top: u(98) }}>
        Aucun type coché
        <Button variant="link" onClick={() => filtrer(TOUS)}>Tout cocher</Button>
      </p>
    );
  }
  const choisir = (l: Ligne, i: number) => {
    choisie.current = l.t !== t;
    setActive(i);
    ouvrir(l);
  };
  const surTouche = (e: KeyboardEvent, i: number) => {
    const suivante = { ArrowDown: i + 1, ArrowUp: i - 1 }[e.key];
    if (e.key === "Enter") choisir(lignes[i]!, i);
    else if (suivante !== undefined && lignes[suivante]) {
      setActive(suivante);
      boite.current!.querySelectorAll<HTMLElement>("[role=row]")[suivante]!.focus();
    } else if (suivante === undefined) return;
    e.preventDefault();
  };
  return (
    <div
      ref={boite} className="absolute overflow-y-auto [scrollbar-width:thin]"
      style={{ left: u(GAUCHE - 6), top: u(HAUT), width: u(MAINTENANT - GAUCHE + 10), height: u(rangs.bas - HAUT) }}
    >
      <Table role="grid" aria-label="Journal : instant, règle, message, trajet" aria-rowcount={lignes.length} className="relative block text-small">
        <TableBody className="block" role="rowgroup">
          {lignes.map((l, i) => {
            const inspectee = selection?.genre === "evenements" && l.n.some((n) => selection.n.includes(n));
            return (
              <TableRow
                key={`${l.t}${l.type}`} role="row" aria-rowindex={i + 1} tabIndex={i === arret ? 0 : -1}
                aria-current={courante(l) ? "time" : undefined} aria-selected={inspectee}
                onClick={() => choisir(l, i)} onKeyDown={(e) => surTouche(e, i)}
                className={`flex h-26 cursor-pointer items-center gap-4 border-0 pr-2 pl-6 whitespace-nowrap -outline-offset-2 ${
                  courante(l) ? "font-bold" : l.t > t ? "text-ink-3" : ""
                } ${inspectee ? "outline-2 outline-ink" : ""}`}
                style={{ background: courante(l) ? (l.rule ? PALE[l.rule] : "var(--color-cached)") : undefined }}
              >
                <Case className="w-39">{instant(l.t, 2)}</Case>
                <Case className="flex w-49 items-center gap-4">
                  {l.rule && <span data-barre="" className="h-14 w-4 shrink-0" style={{ background: TRAIT[l.rule] }} />}
                  {l.rule === 4 ? "panne" : l.rule ? `R${l.rule}` : ""}
                </Case>
                <Case className="min-w-172 font-mono -tracking-[0.035em]">
                  {l.nom}
                  {l.nombre > 1 && <span className="font-sans"> ×{l.nombre}</span>}
                </Case>
                <Case className="flex items-center gap-3">
                  {l.de}
                  {l.vers && <Arrow label="vers" />}
                  {l.vers}
                </Case>
              </TableRow>
            );
          })}
        </TableBody>
      </Table>
    </div>
  );
});

const Case = ({ className, children }: { className: string; children: ReactNode }) => (
  <TableCell role="gridcell" className={`h-auto shrink-0 p-0 ${className}`}>{children}</TableCell>
);
