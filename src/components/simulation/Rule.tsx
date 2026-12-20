import { memo } from "react";
import { captions } from "../../data/index.ts";
import type { RuleId } from "../../engine/types.ts";
import { DROITE, REGLE_X } from "../../layout/rows.ts";
import type { Rangs } from "../../layout/rows.ts";
import type { Scene } from "../../layout/scene.ts";
import { Arrow } from "../arrow.tsx";
import { u } from "./plan.tsx";
import { REGLES } from "./rules.ts";

const legendeDe = (scene: Scene) => captions.steps.find((x) => x.t === scene.pas!.t)!;

/** Règle que l'arrivée applique. Elle peut différer de celle du message. */
export function regleDe(scene: Scene): RuleId | null {
  return scene.silence ? null : ((legendeDe(scene).why || null) as RuleId | null);
}

export const Rule = memo(function Rule({ scene, rangs, groupe }: { scene: Scene; rangs: Rangs; groupe: boolean }) {
  if (scene.pas && scene.silence) return null;
  return (
    <section
      aria-label="Explication" data-regle="" className="absolute"
      style={{ left: u(REGLE_X), top: u(rangs.legende + 3), width: u(DROITE - REGLE_X) }}
    >
      {scene.pas ? <Texte scene={scene} groupe={groupe} /> : <Touches />}
    </section>
  );
});

function Texte({ scene, groupe }: { scene: Scene; groupe: boolean }) {
  const regle = regleDe(scene);
  const cle = groupe ? "fast" : legendeDe(scene).explanation;
  return (
    <>
      <h2 className="flex items-center gap-8 leading-[1.2]">
        {regle && <span className={`size-18 ${REGLES[regle].fond}`} />}
        <span className="text-rule font-bold">{regle ? REGLES[regle].nom : "Scénario"}</span>
        {regle && <span data-sujet="" className="pl-4 text-ink-3">{REGLES[regle].sujet}</span>}
      </h2>
      <p className="pt-3">{captions.explanations[cle as keyof typeof captions.explanations]}</p>
    </>
  );
}

function Touches() {
  return (
    <dl className="grid grid-cols-[calc(190*var(--u))_1fr] gap-y-3">
      <dt className="font-bold">Espace</dt>
      <dd>lecture ou pause</dd>
      <dt>
        <Arrow left label="flèche gauche" /> <Arrow label="flèche droite" />
      </dt>
      <dd>étape précédente ou suivante</dd>
      <dt className="font-bold">Page préc., Page suiv.</dt>
      <dd>chapitre</dd>
      <dt className="font-bold">Clic sur une case</dt>
      <dd>son état complet</dd>
    </dl>
  );
}
