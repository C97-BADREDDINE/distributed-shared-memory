import { useId, useMemo } from "react";
import type { Selection } from "../../layout/inspect.ts";
import type { Filtre } from "../../layout/journal.ts";
import { trace } from "../../data/site.ts";
import { MODULES } from "../../engine/types.ts";
import { duree, instant } from "../../layout/format.ts";
import { bout, flechesDe, NOM_TAILLE, nomsDe, POINTE } from "../../layout/labels.ts";
import type { Fleche } from "../../layout/labels.ts";
import { ENTETE_Y, GAUCHE, HAUT, MAINTENANT } from "../../layout/rows.ts";
import type { Rangs } from "../../layout/rows.ts";
import { bandeDe } from "../../layout/time.ts";
import { mesurerMono, mesurerTexte } from "./measure.ts";
import { croix, ENCRE, FILET, GRIS, LIGNE, PAPIER, Plan, Texte, TRAIT, zigzag } from "./plan.tsx";

const bande = bandeDe(trace);
const PANNE = trace.events.find((e) => e.type === "timerTCrash")!.t;

/** Messages dans le temps. Tout glisse vers la gauche ; l'instant t est au trait « maintenant ». */
export function Diagram({
  t, rangs, filtre, selection, inspecter,
}: { t: number; rangs: Rangs; filtre: Filtre; selection: Selection | null; inspecter: (s: Selection) => void }) {
  const decoupe = useId();
  const { fleches, noms } = useMemo(() => {
    const f = flechesDe(trace, rangs, bande);
    const x = bande.x(PANNE);
    const y = rangs.y.N5;
    return { fleches: f, noms: nomsDe(f, rangs, mesurerMono, { x0: x - 8, y0: y - 8, x1: x + 8, y1: y + 8 }) };
  }, [rangs]);

  const choisis = selection?.genre === "evenements" ? selection.n : [];
  const origine = bande.x(t);
  const X = (x: number) => MAINTENANT + x - origine;
  const visibles = fleches.filter((f) => f.sent < t && X(f.x1) > GAUCHE);
  const xPanne = X(bande.x(PANNE));

  return (
    <Plan x={0} y={HAUT - 4} w={MAINTENANT} h={rangs.basNoms - HAUT + 4} titre="Diagramme des messages dans le temps">
      <clipPath id={decoupe}>
        <rect x={GAUCHE} y={HAUT} width={MAINTENANT - GAUCHE} height={rangs.basNoms - HAUT} />
      </clipPath>

      {bande.instants.map((s) => {
        const x = X(bande.x(s));
        if (s > t || x < GAUCHE) return null;
        const demi = mesurerTexte(instant(s, 2)) / 2;
        return (
          <g key={s}>
            <path d={`M${x} ${ENTETE_Y + 11}V${rangs.bas - 4}`} stroke={FILET} strokeWidth={0.8} />
            {x - demi > GAUCHE - 6 && x + demi < MAINTENANT - 3 && (
              <Texte x={x} y={ENTETE_Y} textAnchor="middle" fill={GRIS}>{instant(s, 2)}</Texte>
            )}
          </g>
        );
      })}

      {MODULES.map((m) => {
        const y = rangs.y[m];
        const fin = m === "N5" && t >= PANNE ? Math.max(GAUCHE, xPanne) : MAINTENANT;
        return (
          <g key={m}>
            <path d={`M${GAUCHE} ${y}H${fin}`} stroke={LIGNE} strokeWidth={1.2} />
            <path d={`M${fin} ${y}H${MAINTENANT}`} stroke={LIGNE} strokeWidth={1.2} strokeDasharray="2 4" />
          </g>
        );
      })}

      {bande.silences.map((s) => {
        if (s.from >= t) return null;
        const x0 = X(bande.x(s.from));
        const x1 = Math.min(MAINTENANT, X(bande.x(s.to)));
        const ecoule = duree(Math.min(t, s.to) - s.from);
        const demi = mesurerTexte(ecoule, true) / 2;
        const milieu = (x0 + x1) / 2;
        // Le zigzag tient entre les deux instants écrits, ou va jusqu'à maintenant.
        const z0 = x0 + 21;
        const z1 = x1 === MAINTENANT ? x1 - 3 : x1 - 21;
        return (
          <g key={s.from}>
            {z0 >= GAUCHE && z1 - z0 > 6 && (
              <path d={zigzag(z0, z1, ENTETE_Y, 2, 4.5)} stroke={LIGNE} strokeWidth={1.4} fill="none" />
            )}
            {milieu - demi >= GAUCHE && milieu + demi < MAINTENANT - 2 && (
              <Texte x={milieu} y={ENTETE_Y - 13} gras textAnchor="middle">{ecoule}</Texte>
            )}
          </g>
        );
      })}

      <g clipPath={`url(#${decoupe})`}>
        {visibles.map((f) => (
          <Trace
            key={`${f.t}${f.type}${f.src}${f.dst}`} f={f} t={t} dx={MAINTENANT - origine}
            cochee={filtre.has(f.type)} choisie={f.n.some((n) => choisis.includes(n))}
            inspecter={() => inspecter({ genre: "evenements", n: f.n })}
          />
        ))}
      </g>

      {PANNE <= t && xPanne > GAUCHE + 8 && (
        <path data-pointe="" d={croix(Math.min(MAINTENANT - 8, xPanne), rangs.y.N5, 6)} stroke={ENCRE} strokeWidth={2.6} />
      )}

      {noms.map((n) => {
        const x0 = X(n.x0);
        const x1 = X(n.x1);
        if (!filtre.has(n.type) || n.sent >= t || x0 < GAUCHE - 2 || x1 > MAINTENANT) return null;
        return (
          <g
            key={`${n.t}${n.texte}`} className="cursor-pointer"
            onClick={() => inspecter({ genre: "evenements", n: n.n })}
            data-nom={n.texte} data-arrive={t <= n.t ? "" : undefined}
          >
            <rect x={x0} y={n.y0} width={x1 - x0} height={n.y1 - n.y0} fill={PAPIER} />
            <Texte x={x0 + 2} y={(n.y0 + n.y1) / 2} mono gras={t <= n.t} taille={NOM_TAILLE}>{n.texte}</Texte>
          </g>
        );
      })}
    </Plan>
  );
}

/** Une flèche, en route, arrivée ou perdue. */
function Trace({
  f, t, dx, cochee, choisie, inspecter,
}: { f: Fleche; t: number; dx: number; cochee: boolean; choisie: boolean; inspecter: () => void }) {
  // Un type décoché reste dessiné, en gris et en trait fin : l'état ne change jamais sans raison visible.
  const actuelle = cochee && t <= f.t;
  const part = Math.min(1, (t - f.sent) / (f.t - f.sent));
  const [x, y] = bout(f, part);
  const perdue = f.ignored && part === 1;
  const [l, m] = actuelle ? POINTE.epaisse : POINTE.fine;
  const longueur = Math.hypot(x - f.x0, y - f.y0);
  if (longueur < 1) return null;
  const cx = (x - f.x0) / longueur;
  const cy = (y - f.y0) / longueur;
  const pointe = Math.min(l, longueur);
  const [bx, by] = [x - cx * pointe, y - cy * pointe];
  const couleur = cochee && f.rule ? TRAIT[f.rule] : LIGNE;
  return (
    <g transform={`translate(${dx} 0)`} data-fleche={`${f.type} ${f.src} ${f.dst}`} data-cochee={cochee}
      className="cursor-pointer" onClick={inspecter}
    >
      {choisie && <path data-choisie="" d={`M${f.x0} ${f.y0}L${x} ${y}`} stroke={ENCRE} strokeWidth={actuelle ? 8 : 6} />}
      {/* Une flèche est fine : la zone où cliquer est plus large. */}
      <path d={`M${f.x0} ${f.y0}L${x} ${y}`} stroke="transparent" strokeWidth={12} />
      <path
        d={perdue ? `M${f.x0} ${f.y0}L${x} ${y}` : `M${f.x0} ${f.y0}L${bx} ${by}`}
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
