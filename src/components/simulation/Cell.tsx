import type { BlockState } from "../../engine/types.ts";
import { ENCRE, FILET, PAPIER, Texte } from "./plan.tsx";

export type Aspect = BlockState | "REPLIQUE" | "EN_PANNE";
const FOND: Record<Aspect, string> = {
  OWNER: ENCRE,
  VALID_CACHE: "var(--color-cached)",
  PENDING_INVALIDATION: PAPIER,
  MIGRATING: PAPIER,
  INVALID: "none",
  REPLIQUE: PAPIER,
  EN_PANNE: "var(--color-down)",
};

/** Une case : son fond dit son état, son nombre est `data`. x et y donnent son centre. */
export function Cell({
  aspect, x, y, w, h, valeur, compteur,
}: { aspect: Aspect; x: number; y: number; w: number; h: number; valeur?: number; compteur?: string | null }) {
  const g = x - w / 2;
  const t = y - h / 2;
  const contour = aspect === "INVALID" ? FILET : aspect === "EN_PANNE" ? FOND.EN_PANNE : ENCRE;
  const trait = aspect === "INVALID" ? 1 : 1.5;
  const couleur = aspect === "OWNER" || aspect === "EN_PANNE" ? PAPIER : ENCRE;
  const nombre = valeur === undefined ? "" : String(valeur);
  // Dans une case MIGRATING, le nombre tient dans la moitié claire.
  const [nx, ny] = aspect === "MIGRATING" ? [x + w * 0.22, y - h * 0.22] : [x, compteur ? y - 7.5 : y];
  return (
    <>
      <rect
        x={g + trait / 2} y={t + trait / 2} width={w - trait} height={h - trait}
        fill={FOND[aspect]} stroke={contour} strokeWidth={trait}
        strokeDasharray={aspect === "REPLIQUE" ? "4 2.5" : undefined}
      />
      {aspect === "PENDING_INVALIDATION" && <Hachures g={g + 2} t={t + 2} w={w - 4} h={h - 4} />}
      {aspect === "MIGRATING" && <path d={`M${g} ${t}V${t + h}H${g + w}z`} fill={ENCRE} />}
      {aspect === "PENDING_INVALIDATION" && nombre && (
        <rect x={x - nombre.length * 4.6 - 1} y={y - 8} width={nombre.length * 9.2 + 2} height={16} fill={PAPIER} />
      )}
      {nombre && (
        // Quatre chiffres ne tiennent que dans la police proportionnelle.
        <Texte
          x={nx} y={ny} mono={nombre.length < 4} textAnchor="middle" fill={couleur}
          textLength={nombre.length > 3 ? w - 3 : undefined}
        >
          {nombre}
        </Texte>
      )}
      {compteur && (
        <Texte x={x} y={y + 8} mono gras textAnchor="middle" fill={couleur}>
          {compteur}
        </Texte>
      )}
    </>
  );
}

/** Traits obliques, coupés aux bords de la case. */
function Hachures({ g, t, w, h }: { g: number; t: number; w: number; h: number }) {
  const traits = [];
  for (let c = 7; c < w + h; c += 8) {
    // Droite x + y = c, dans le repère de la case.
    const [xa, xb] = [Math.max(0, c - h), Math.min(w, c)];
    traits.push(`M${g + xa} ${t + c - xa}L${g + xb} ${t + c - xb}`);
  }
  return <path d={traits.join("")} stroke={ENCRE} strokeWidth={3} fill="none" />;
}
