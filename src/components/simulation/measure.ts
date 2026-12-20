// Largeur réelle des textes, en unités. Si une police manque, les noms restent bien placés.
const toile = document.createElement("canvas").getContext("2d")!;
const connues = new Map<string, number>();

function mesurer(police: string, texte: string): number {
  const cle = police + texte;
  let l = connues.get(cle);
  if (l === undefined) {
    toile.font = police;
    l = toile.measureText(texte).width;
    connues.set(cle, l);
  }
  return l;
}
/** Le gras est le plus large : la place d'un nom convient aux deux graisses. */
export const mesurerMono = (texte: string) => mesurer('700 14px "Atkinson Mono", Consolas, monospace', texte);
export const mesurerTexte = (texte: string, gras = false) =>
  mesurer(`${gras ? 700 : 400} 14px "Atkinson Next", system-ui, sans-serif`, texte);
