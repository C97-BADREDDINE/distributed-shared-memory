import { memo, useRef } from "react";
import type { PointerEvent } from "react";
import { captions } from "../../data/index.ts";
import { trace } from "../../data/site.ts";
import { duree, instant } from "../../layout/format.ts";
import { GAUCHE, PAGE } from "../../layout/rows.ts";
import type { Rangs } from "../../layout/rows.ts";
import type { Filtre } from "../../layout/journal.ts";
import type { Scene } from "../../layout/scene.ts";
import { BARRE_X, barreDe } from "../../layout/time.ts";
import { SPEEDS } from "../../player/player.ts";
import type { Player, PlayerState, Speed } from "../../player/player.ts";
import { Button } from "../ui/button.tsx";
import { NativeSelect, NativeSelectOption } from "../ui/native-select.tsx";
import { croix, ENCRE, FILET, GRIS, LIGNE, Plan, Texte, TRAIT, u, zigzag } from "./plan.tsx";

const barre = barreDe(trace);
const AXE = 58;
const nomDuChapitre = (id: string) => captions.chapters.find((c) => c.id === id)!.name;

export function TimeBar({
  lecteur, etat, scene, rangs, filtre,
}: { lecteur: Player; etat: PlayerState; scene: Scene; rangs: Rangs; filtre: Filtre }) {
  const chapitre = scene.silence ? null : (scene.pas?.events[0]!.chapter ?? null);
  return (
    <section aria-label="Barre de temps">
      <Chapitres lecteur={lecteur} chapitre={chapitre} rangs={rangs} filtre={filtre} />
      <Commandes lecteur={lecteur} enLecture={etat.status !== "paused"} speed={etat.speed} rangs={rangs} />
      <Poignee lecteur={lecteur} etat={etat} chapitre={chapitre} rangs={rangs} />
    </section>
  );
}

/** Le fond de la barre. Il ne change qu'avec le chapitre et le filtre. */
const Chapitres = memo(function Chapitres({
  lecteur, chapitre, rangs, filtre,
}: { lecteur: Player; chapitre: string | null; rangs: Rangs; filtre: Filtre }) {
  const axe = rangs.barre + AXE;
  return (
    <Plan x={BARRE_X - 10} y={rangs.barre} w={PAGE - BARRE_X + 10} h={86} titre="Chapitres et silences" role="group">
      {trace.chapters.map((c, i) => {
        const x = barre.chapitres[i]!.x;
        return (
          <a
            key={c.id} href={`#t=${c.from / 1000}`} aria-current={c.id === chapitre ? "true" : undefined}
            onClick={(e) => {
              e.preventDefault();
              lecteur.seek(c.from);
            }}
          >
            <rect x={x - 4} y={rangs.barre - 1} width={nomDuChapitre(c.id).length * 7 + 14} height={26} fill="transparent" />
            <Texte x={x} y={rangs.barre + 10} gras={c.id === chapitre}>{nomDuChapitre(c.id)}</Texte>
          </a>
        );
      })}
      {barre.traits.map((r) => {
        const coches = r.messages.filter((m) => filtre.has(m.type));
        const regle = coches.at(-1)?.rule;
        return (
          <path
            key={r.t} data-trait={coches.length ? "coche" : "pale"}
            d={`M${r.x} ${axe - 2}V${axe - 7.5 - 1.6 * (coches.length || r.nombre)}`}
            stroke={regle ? TRAIT[regle] : FILET} strokeWidth={1.7}
          />
        );
      })}
      {barre.segments.map((s) =>
        s.silence ? (
          <g key={s.from} data-silence="">
            <path d={zigzag(s.x0, s.x1, axe, 4, 4)} stroke={LIGNE} strokeWidth={1.3} fill="none" />
            <Texte x={(s.x0 + s.x1) / 2} y={axe + 17} textAnchor="middle" fill={GRIS}>{duree(s.to - s.from)}</Texte>
          </g>
        ) : (
          <path key={s.from} d={`M${s.x0} ${axe}H${s.x1}`} stroke={ENCRE} strokeWidth={2} />
        ),
      )}
      <path d={croix(barre.panne, axe - 10, 5)} stroke={ENCRE} strokeWidth={2.2} />
    </Plan>
  );
});

/** La poignée, et toute la largeur où cliquer ou glisser. Les touches sont dans keyboard.ts. */
function Poignee({
  lecteur, etat, chapitre, rangs,
}: { lecteur: Player; etat: PlayerState; chapitre: string | null; rangs: Rangs }) {
  /** Pendant un glissement : la lecture reprendra-t-elle au relâchement ? */
  const reprendre = useRef<boolean | null>(null);
  const axe = rangs.barre + AXE;
  const x = barre.x(etat.t);
  // Même cadre que le fond, pour des bords identiques au pixel près. Seule la zone
  // sous les noms des chapitres reçoit la souris.
  const vue = { x: BARRE_X - 10, y: rangs.barre, w: PAGE - BARRE_X + 10, h: 86 };

  const suivre = (e: PointerEvent<SVGSVGElement>) => {
    const b = e.currentTarget.getBoundingClientRect();
    lecteur.seek(barre.t(vue.x + ((e.clientX - b.left) / b.width) * vue.w));
  };
  const lacher = () => {
    if (reprendre.current) lecteur.play();
    reprendre.current = null;
  };
  return (
    <svg
      role="slider" tabIndex={0} aria-label="Instant"
      aria-valuemin={0} aria-valuemax={trace.end / 1000} aria-valuenow={Math.floor(etat.t) / 1000}
      aria-valuetext={`${instant(etat.t)} secondes, ${chapitre ? nomDuChapitre(chapitre) : "aucun message"}`}
      viewBox={`${vue.x} ${vue.y} ${vue.w} ${vue.h}`}
      className="group pointer-events-none absolute touch-none overflow-visible outline-none"
      style={{ left: u(vue.x), top: u(vue.y), width: u(vue.w), height: u(vue.h) }}
      onPointerDown={(e) => {
        if (e.button !== 0) return;
        e.currentTarget.setPointerCapture(e.pointerId);
        reprendre.current = etat.status === "playing";
        lecteur.pause();
        suivre(e);
      }}
      onPointerMove={(e) => {
        if (reprendre.current !== null) suivre(e);
      }}
      onPointerUp={lacher}
      onPointerCancel={lacher}
    >
      <rect
        x={vue.x + 2} y={axe - 32} width={vue.w - 4} height={58} fill="transparent" strokeWidth={2.5}
        className="pointer-events-auto cursor-pointer group-focus-visible:stroke-ink"
      />
      <path d={`M${x} ${axe}V${axe - 38}`} stroke={ENCRE} strokeWidth={3} />
      <circle cx={x} cy={axe} r={7} fill={ENCRE} />
    </svg>
  );
}

const Commandes = memo(function Commandes({
  lecteur, enLecture, speed, rangs,
}: { lecteur: Player; enLecture: boolean; speed: Speed; rangs: Rangs }) {
  return (
    <>
      <div className="absolute flex items-center gap-8" style={{ left: u(GAUCHE), top: u(rangs.barre + 33) }}>
        <Button aria-label="Étape précédente" onClick={lecteur.stepBack}>
          <svg viewBox="0 0 16 18" aria-hidden="true" className="h-18 w-16 fill-current">
            <path d="M0 0h3v18H0zM16 0v18L4 9z" />
          </svg>
        </Button>
        <Button aria-label={enLecture ? "Pause" : "Lecture"} onClick={lecteur.toggle}>
          <svg viewBox="0 0 22 26" aria-hidden="true" className="h-26 w-22 fill-current">
            <path d={enLecture ? "M1 1h7v24H1zM14 1h7v24h-7z" : "M0 0v26l22-13z"} />
          </svg>
        </Button>
        <Button aria-label="Étape suivante" onClick={lecteur.stepForward}>
          <svg viewBox="0 0 16 18" aria-hidden="true" className="h-18 w-16 fill-current">
            <path d="M13 0h3v18h-3zM0 0v18L12 9z" />
          </svg>
        </Button>
      </div>
      <label className="absolute z-1 text-small leading-none before:absolute before:inset-x-0 before:-top-1 before:-bottom-1 before:content-['']" style={{ left: u(GAUCHE), top: u(rangs.barre + 62) }}>
        vitesse{" "}
        <NativeSelect value={speed} onChange={(e) => lecteur.setSpeed(Number(e.target.value) as Speed)}>
          {SPEEDS.map((v) => (
            <NativeSelectOption key={v} value={v}>×{String(v).replace(".", ",")}</NativeSelectOption>
          ))}
        </NativeSelect>
      </label>
    </>
  );
});
