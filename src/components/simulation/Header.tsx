import { memo } from "react";
import { captions } from "../../data/index.ts";
import { instant } from "../../layout/format.ts";
import { DROITE, GAUCHE } from "../../layout/rows.ts";
import type { Scene } from "../../layout/scene.ts";
import { Cell } from "./Cell.tsx";
import type { Aspect } from "./Cell.tsx";
import { u } from "./plan.tsx";
import { REGLES } from "./rules.ts";

const ETATS: Aspect[] = ["OWNER", "VALID_CACHE", "PENDING_INVALIDATION", "MIGRATING", "INVALID", "REPLIQUE"];

export function Header({ t, scene, partir }: { t: number; scene: Scene; partir: () => void }) {
  const chapitre = captions.chapters.find((c) => c.id === scene.pas?.events[0]!.chapter);
  return (
    <header>
      <div className="absolute flex items-baseline gap-18 whitespace-nowrap" style={{ left: u(GAUCHE), top: u(11) }}>
        <span className="font-mono text-time leading-none font-bold">{instant(t)} s</span>
        {!scene.pas || !chapitre ? (
          <span>état initial</span>
        ) : scene.silence ? (
          <span>aucun message</span>
        ) : (
          <span>
            <b className="font-bold">{chapitre.name} :</b> {chapitre.title}
          </span>
        )}
      </div>
      <Reperages partir={partir} />
    </header>
  );
}

/** Ce qui ne dépend pas de l'instant. */
const Reperages = memo(function Reperages({ partir }: { partir: () => void }) {
  return (
    <>
      <ul className="absolute flex gap-16 text-small leading-none" style={{ left: u(GAUCHE), top: u(45) }}>
        {Object.values(REGLES).map((r) => (
          <li key={r.nom} className="flex items-center gap-6">
            <span className={`h-4 w-24 ${r.fond}`} />
            {r.nom}
          </li>
        ))}
      </ul>
      <ul
        className="absolute flex justify-end gap-16 text-small leading-none whitespace-nowrap"
        style={{ left: u(600), width: u(DROITE - 600), top: u(16) }}
      >
        {ETATS.map((aspect) => (
          <li key={aspect} className="flex items-center gap-6">
            <svg viewBox="0 0 18 18" aria-hidden="true" className="size-18">
              <Cell aspect={aspect} x={9} y={9} w={18} h={18} />
            </svg>
            {aspect === "REPLIQUE" ? "réplique" : aspect}
          </li>
        ))}
      </ul>
      <a
        href="#reperes" data-vers-reperes="" onClick={partir}
        className="absolute z-1 text-small leading-none underline underline-offset-4 before:absolute before:inset-x-0 before:-inset-y-6 before:content-['']"
        style={{ right: u(2), top: u(47) }}
      >
        Le projet : problème, solution, messages
      </a>
    </>
  );
});
