import { useMemo } from "react";
import { trace } from "../../data/site.ts";
import { silencesOf } from "../../engine/steps.ts";
import { MODULES } from "../../engine/types.ts";
import type { ModuleId } from "../../engine/types.ts";
import { boiteA, longueurDe, morceau, placesDe, pointA } from "../../layout/cercle.ts";
import type { Courbe } from "../../layout/cercle.ts";
import { duree, nomModule } from "../../layout/format.ts";
import type { Selection } from "../../layout/inspect.ts";
import type { Filtre } from "../../layout/journal.ts";
import { debutPointe, flechesA, flechesDe, NOM_TAILLE, nomsDe, POINTE } from "../../layout/labels.ts";
import type { Fleche } from "../../layout/labels.ts";
import { GAUCHE, HAUT, MEMOIRE_X } from "../../layout/rows.ts";
import type { Rangs } from "../../layout/rows.ts";
import { mesurerMono } from "./measure.ts";
import { croix, ENCRE, FILET, GRIS, LIGNE, PAPIER, Plan, Texte, TRAIT, zigzag } from "./plan.tsx";

const PANNE = trace.events.find((e) => e.type === "timerTCrash")!.t;
const silences = silencesOf(trace);
const visiblesA = flechesA(trace);
const liens = MODULES.flatMap((a, i) => MODULES.slice(i + 1).map((b): [ModuleId, ModuleId] => [a, b]));
const trait = ([a, b, c]: Courbe) => `M${a[0]} ${a[1]}Q${b[0]} ${b[1]} ${c[0]} ${c[1]}`;

/** Messages à l'instant t : le serveur au centre, les six nœuds autour. */
export function Diagram({
  t, rangs, filtre, selection, inspecter,
}: { t: number; rangs: Rangs; filtre: Filtre; selection: Selection | null; inspecter: (s: Selection) => void }) {
  const { places, fleches } = useMemo(() => {
    const p = placesDe(rangs);
    return { places: p, fleches: flechesDe(trace, p) };
  }, [rangs]);
  const enPanne = t >= PANNE;
  const boiteN5 = boiteA(places, "N5");
  const [xCroix, yCroix] = [boiteN5.x0 - 14, places.N5[1]];

  const { actuelles, passees } = visiblesA(fleches, t);
  const arrivee = actuelles[0]?.t;
  // Les mêmes flèches restent visibles pendant tout un trajet : les noms ne sont placés qu'une fois.
  const noms = useMemo(() => {
    if (arrivee === undefined) return [];
    const v = visiblesA(fleches, arrivee);
    const marque = { x0: xCroix - 8, y0: yCroix - 8, x1: xCroix + 8, y1: yCroix + 8 };
    return nomsDe(v.actuelles, v.passees, places, rangs.basNoms, mesurerMono, arrivee >= PANNE ? marque : null);
  }, [arrivee, fleches, places, rangs, xCroix, yCroix]);

  const choisis = selection?.genre === "evenements" ? selection.n : [];
  const silence = silences.find((s) => s.from < t && (t < s.to || s.to === trace.end));

  return (
    <Plan
      x={0} y={HAUT - 4} w={MEMOIRE_X} h={rangs.basNoms - HAUT + 4}
      titre="Diagramme des messages : le serveur au centre, les six nœuds autour"
    >
      {liens.map(([a, b]) => (
        <path key={a + b} d={`M${places[a].join(" ")}L${places[b].join(" ")}`} stroke={FILET} strokeWidth={0.8} />
      ))}

      {silence && (
        <g data-silence="">
          <path d={zigzag(GAUCHE, GAUCHE + 24, HAUT + 14, 2, 4.5)} stroke={LIGNE} strokeWidth={1.4} fill="none" />
          <Texte x={GAUCHE + 31} y={HAUT + 14} gras>{duree(t - silence.from)}</Texte>
        </g>
      )}

      {[...passees, ...actuelles].map((f) => (
        <Trace
          key={`${f.t}${f.type}${f.src}${f.dst}`} f={f} t={t}
          cochee={filtre.has(f.type)} choisie={f.n.some((n) => choisis.includes(n))}
          inspecter={() => inspecter({ genre: "evenements", n: f.n })}
        />
      ))}

      {MODULES.map((m) => {
        const { x0, y0, x1, y1 } = boiteA(places, m);
        const arret = m === "N5" && enPanne;
        return (
          <g key={m} data-module={m}>
            <rect
              x={x0} y={y0} width={x1 - x0} height={y1 - y0} fill={PAPIER}
              stroke={arret ? GRIS : ENCRE} strokeWidth={2} strokeDasharray={arret ? "2 4" : undefined}
            />
            <Texte x={places[m][0]} y={places[m][1]} gras taille={16} textAnchor="middle" fill={arret ? GRIS : ENCRE}>
              {nomModule(m)}
            </Texte>
          </g>
        );
      })}
      {enPanne && <path data-pointe="" d={croix(xCroix, yCroix, 6)} stroke={ENCRE} strokeWidth={2.6} />}

      {noms.map((n) => {
        if (!filtre.has(n.type)) return null;
        return (
          <g
            key={n.texte} className="cursor-pointer"
            onClick={() => inspecter({ genre: "evenements", n: n.n })}
            data-nom={n.texte} data-arrive=""
          >
            <rect x={n.x0} y={n.y0} width={n.x1 - n.x0} height={n.y1 - n.y0} fill={PAPIER} />
            <Texte x={n.x0 + 2} y={(n.y0 + n.y1) / 2} mono gras taille={NOM_TAILLE}>{n.texte}</Texte>
          </g>
        );
      })}
    </Plan>
  );
}

/** Une flèche, en route, arrivée ou perdue. */
function Trace({
  f, t, cochee, choisie, inspecter,
}: { f: Fleche; t: number; cochee: boolean; choisie: boolean; inspecter: () => void }) {
  // Un type décoché reste dessiné, en gris et en trait fin : l'état ne change jamais sans raison visible.
  const actuelle = cochee && t <= f.t;
  const part = Math.min(1, (t - f.sent) / (f.t - f.sent));
  const faite = morceau(f.courbe, 0, part);
  const longueur = longueurDe(faite);
  if (longueur < 1) return null;
  const [x, y] = faite[2];
  const perdue = f.ignored && part === 1;
  const [l, m] = actuelle ? POINTE.epaisse : POINTE.fine;
  const base = debutPointe(faite, l);
  const [bx, by] = pointA(faite, base);
  const cote = Math.hypot(x - bx, y - by);
  const [cx, cy] = [(x - bx) / cote, (y - by) / cote];
  const couleur = cochee && f.rule ? TRAIT[f.rule] : LIGNE;
  return (
    <g data-fleche={`${f.type} ${f.src} ${f.dst}`} data-cochee={cochee} className="cursor-pointer" onClick={inspecter} fill="none">
      {choisie && <path data-choisie="" d={trait(faite)} stroke={ENCRE} strokeWidth={actuelle ? 8 : 6} />}
      {/* Une flèche est fine : la zone où cliquer est plus large. */}
      <path d={trait(faite)} stroke="transparent" strokeWidth={12} />
      <path
        d={trait(perdue ? faite : morceau(faite, 0, base))}
        stroke={couleur} strokeWidth={actuelle ? 3.6 : 1.7}
        strokeDasharray={f.reponse ? (actuelle ? "7 4" : "6 4") : undefined}
      />
      {perdue ? (
        <path data-pointe="" d={croix(x, y, 6)} stroke={couleur} strokeWidth={actuelle ? 3 : 2.4} />
      ) : (
        <path
          data-pointe=""
          d={`M${x} ${y}L${bx - cy * m} ${by + cx * m}L${bx + cy * m} ${by - cx * m}z`}
          fill={couleur}
        />
      )}
    </g>
  );
}
