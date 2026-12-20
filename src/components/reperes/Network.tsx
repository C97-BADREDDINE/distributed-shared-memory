import { trace } from "../../data/site.ts";
import { MODULES } from "../../engine/types.ts";
import { nomModule } from "../../layout/format.ts";
import { epaisseur, etiquettesDe, liensDe, PLACES, RESEAU } from "../../layout/reperes.ts";
import { boiteDe } from "../../layout/rows.ts";
import { ENCRE, GRIS, LIGNE, PAPIER, Texte, u } from "../simulation/plan.tsx";

const liens = liensDe(trace);
const etiquettes = etiquettesDe(liens);
const description = liens.map((l) => `${nomModule(l.a)} et ${l.b} : ${l.nombre || "aucun"}`).join(", ");

/** Les sept modules et leurs 21 liens. */
export function Network() {
  return (
    <svg
      role="img" aria-label={`Messages passés sur chaque lien. ${description}.`}
      viewBox={`0 0 ${RESEAU.largeur} ${RESEAU.hauteur}`} className="block"
      style={{ width: u(RESEAU.largeur), height: u(RESEAU.hauteur) }}
    >
      {liens.map(({ a, b, nombre }) => {
        const [[x0, y0], [x1, y1]] = [PLACES[a], PLACES[b]];
        return (
          <path
            key={a + b} data-lien={`${a} ${b} ${nombre}`} d={`M${x0} ${y0}L${x1} ${y1}`}
            stroke={nombre ? GRIS : LIGNE} strokeWidth={nombre ? epaisseur(nombre) : 1.2}
            strokeDasharray={nombre ? undefined : "2 5"}
          />
        );
      })}
      {[...etiquettes].map(([{ a, b, nombre }, { x, y, l, h }]) => (
        <g key={a + b} data-nombre={`${a} ${b}`}>
          <rect x={x - l} y={y - h} width={2 * l} height={2 * h} fill={PAPIER} />
          <Texte x={x} y={y} textAnchor="middle">{nombre}</Texte>
        </g>
      ))}
      {MODULES.map((m) => {
        const [x, y] = PLACES[m];
        const [l, h] = boiteDe(m);
        return (
          <g key={m} data-module={m}>
            <rect x={x - l / 2} y={y - h / 2} width={l} height={h} fill={PAPIER} stroke={ENCRE} strokeWidth={2} />
            <Texte x={x} y={y} gras taille={16} textAnchor="middle">{nomModule(m)}</Texte>
          </g>
        );
      })}
    </svg>
  );
}
