import type { ComponentProps, ReactNode } from "react";

/** Convertit des unités en longueur CSS. */
export const u = (n: number) => `calc(${n} * var(--u))`;

/** Couleurs des règles : trait, puis colonne pâle. */
export const TRAIT = { 1: "var(--color-rule-1)", 2: "var(--color-rule-2)", 3: "var(--color-rule-3)", 4: "var(--color-rule-4)" };
export const PALE = { 1: "var(--color-wash-1)", 2: "var(--color-wash-2)", 3: "var(--color-wash-3)", 4: "var(--color-wash-4)" };
export const ENCRE = "var(--color-ink)";
export const GRIS = "var(--color-ink-3)";
export const LIGNE = "#8a8f98";
export const FILET = "var(--color-hairline)";
export const PAPIER = "var(--color-paper)";

type PlanProps = Omit<ComponentProps<"svg">, "x" | "y"> & {
  x: number; y: number; w: number; h: number; titre: string; role?: "img" | "group" | "grid"; children: ReactNode;
};
/** Dessin placé dans la page. Ses coordonnées sont celles de la page, en unités. */
export function Plan({ x, y, w, h, titre, role = "img", children, ...props }: PlanProps) {
  return (
    <svg
      role={role}
      aria-label={titre}
      viewBox={`${x} ${y} ${w} ${h}`}
      fontSize={14}
      // Le contour d'un élément actif dépasse un peu du dessin.
      className={role === "img" ? "absolute" : "absolute overflow-visible"}
      style={{ left: u(x), top: u(y), width: u(w), height: u(h) }}
      {...props}
    >
      {children}
    </svg>
  );
}

type TexteProps = ComponentProps<"text"> & { x: number; y: number; mono?: boolean; gras?: boolean; taille?: number };
/** Texte centré en hauteur sur y. */
export function Texte({ y, mono, gras, taille = 14, ...props }: TexteProps) {
  return (
    <text
      y={y + taille * 0.34}
      fontSize={taille}
      fontFamily={mono ? "var(--font-mono)" : undefined}
      fontWeight={gras ? 700 : undefined}
      fill={ENCRE}
      {...props}
    />
  );
}

/** Ligne brisée d'un silence. */
export function zigzag(x0: number, x1: number, y: number, dents: number, haut: number): string {
  const n = dents * 2;
  const points = Array.from({ length: n + 1 }, (_, i) => {
    const bord = i === 0 || i === n;
    return `${x0 + ((x1 - x0) * i) / n} ${bord ? y : y + (i % 2 ? haut : -haut)}`;
  });
  return `M${points.join("L")}`;
}
export const croix = (x: number, y: number, r: number) =>
  `M${x - r} ${y - r}L${x + r} ${y + r}M${x + r} ${y - r}L${x - r} ${y + r}`;
