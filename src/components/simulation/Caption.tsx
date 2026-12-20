import { memo } from "react";
import type { ReactNode } from "react";
import { captions } from "../../data/index.ts";
import { trace } from "../../data/site.ts";
import { stateAt } from "../../engine/state.ts";
import { MODULES } from "../../engine/types.ts";
import type { MessageEvent, ModuleId, RuleId } from "../../engine/types.ts";
import { nomModule } from "../../layout/format.ts";
import { GAUCHE, REGLE_X } from "../../layout/rows.ts";
import type { Rangs } from "../../layout/rows.ts";
import type { Scene } from "../../layout/scene.ts";
import { croix, TRAIT, u } from "./plan.tsx";

/** `groupe` : une seule légende pour les 18 lectures identiques, en lecture continue seulement. */
export const Caption = memo(function Caption({ scene, rangs, groupe }: { scene: Scene; rangs: Rangs; groupe: boolean }) {
  const { titre, dite, champs, phrase } = textes(scene, groupe);
  return (
    <>
      {/* La même légende d'une seule pièce, lue à chaque pas sans déplacer le clavier.
          Pendant les lectures identiques elle ne change pas : elle n'est dite qu'une fois. */}
      <p role="status" aria-atomic="true" className="sr-only">
        {[dite, groupe ? "" : champs, phrase].filter(Boolean).map((s) => s.replace(/\.?$/, ".")).join(" ")}
      </p>
      <section
        aria-hidden="true" data-legende="" className="absolute"
        style={{ left: u(GAUCHE), top: u(rangs.legende), width: u(REGLE_X - GAUCHE - 26) }}
      >
        <h2 className="flex items-center text-title leading-[1.15] font-bold whitespace-nowrap">{titre}</h2>
        {champs && <p className="pt-2">{champs}</p>}
        <p className="pt-3 text-ink-2">{phrase}</p>
      </section>
    </>
  );
});

function textes({ pas, silence }: Scene, groupe: boolean): {
  titre: ReactNode;
  /** Le titre, pour un lecteur d'écran. */
  dite: string;
  champs: string;
  phrase: string;
} {
  if (silence) {
    const s = captions.silences.find((x) => x.from === silence.from)!;
    return { titre: s.head, dite: s.head, champs: "", phrase: s.effect };
  }
  const legende = captions.steps.find((x) => x.t === pas!.t)!;
  const messages = pas!.events.filter((e) => e.kind === "message");
  if (groupe) {
    const c = messages[0]!.fields.index;
    // N4 possède les cases 12 à 15 : elles ne comptent pas comme lectures distantes.
    const lecture = c < 12 ? c + 1 : c - 3;
    return {
      titre: "N4 lit les cases une par une",
      dite: "N4 lit les cases une par une",
      champs: `case ${c}, lecture ${lecture} sur 19, somme provisoire ${stateAt(trace, pas!.t).nodes.N4.d1Sum}`,
      phrase: "Chaque lecture distante demande les quatre mêmes messages.",
    };
  }
  const cites = messages.filter((m) => m.type === legende.head.split("(")[0]);
  return {
    titre: cites.length ? <TitreMessage nom={legende.head} messages={cites} /> : legende.head,
    dite: cites.length
      ? `${legende.head}, ${liste(cites.map((m) => m.src))} vers ${liste(cites.map((m) => m.at))}${cites.every((m) => m.ignored) ? ", message ignoré" : ""}`
      : legende.head,
    champs: legende.fields,
    phrase: legende.effect,
  };
}

const liste = (modules: ModuleId[]) =>
  MODULES.filter((m) => modules.includes(m)).map(nomModule).join(", ");

function TitreMessage({ nom, messages }: { nom: string; messages: MessageEvent[] }) {
  return (
    <>
      <span className="shrink-0 font-mono">{nom}</span>
      {/* Seul cet espace se resserre quand le titre est long. */}
      <span className="w-24" />
      <span className="flex shrink-0 items-center gap-10">
        {liste(messages.map((m) => m.src))}
        <Trajet regle={messages[0]!.rule!} perdu={messages.every((m) => m.ignored)} />
        {liste(messages.map((m) => m.at))}
      </span>
    </>
  );
}

function Trajet({ regle, perdu }: { regle: RuleId; perdu: boolean }) {
  return (
    <svg viewBox="0 0 42 18" role="img" aria-label={perdu ? "vers, sans réponse de" : "vers"} className="h-18 w-42">
      <path d={perdu ? "M0 9H34" : "M0 9H28"} stroke={TRAIT[regle]} strokeWidth={4.5} />
      {perdu ? (
        <path d={croix(33, 9, 7)} stroke={TRAIT[regle]} strokeWidth={4} />
      ) : (
        <path d="M26 1v16l16-8z" fill={TRAIT[regle]} />
      )}
    </svg>
  );
}
