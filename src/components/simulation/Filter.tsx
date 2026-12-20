import { memo } from "react";
import { trace } from "../../data/site.ts";
import { MESSAGE_TYPES } from "../../engine/types.ts";
import type { MessageType } from "../../engine/types.ts";
import { compterParType, TOUS } from "../../layout/journal.ts";
import type { Filtre } from "../../layout/journal.ts";
import { GAUCHE } from "../../layout/rows.ts";
import { Button } from "../ui/button.tsx";
import { Checkbox } from "../ui/checkbox.tsx";
import { u } from "./plan.tsx";

const nombres = compterParType(trace);
const total = (f: Filtre) => [...f].reduce((n, m) => n + nombres[m], 0);
const AUCUN: Filtre = new Set();

/** Les 18 types du tableau 6, avec le nombre de messages de chacun. */
export const Filter = memo(function Filter({ filtre, filtrer }: { filtre: Filtre; filtrer: (f: Filtre) => void }) {
  const basculer = (m: MessageType) => {
    const f = new Set(filtre);
    if (!f.delete(m)) f.add(m);
    filtrer(f);
  };
  return (
    <div className="absolute text-small" style={{ left: u(GAUCHE), top: u(98), width: u(376) }}>
      <div className="grid grid-flow-col grid-cols-2 grid-rows-9 gap-x-40" role="group" aria-label="Types de messages">
        {MESSAGE_TYPES.map((m) => (
          <label key={m} className="flex h-26 cursor-pointer items-center gap-8">
            <Checkbox checked={filtre.has(m)} onCheckedChange={() => basculer(m)} aria-label={`${m}, ${nombres[m]}`} />
            <span className="font-mono">{m}</span>
            <span className="ml-auto text-ink-3">{nombres[m]}</span>
          </label>
        ))}
      </div>
      <p className="flex items-center gap-22 pt-10">
        <Button variant="link" onClick={() => filtrer(TOUS)}>Tout cocher</Button>
        <Button variant="link" onClick={() => filtrer(AUCUN)}>Tout décocher</Button>
        <span data-total="" className="text-ink-2">
          {filtre.size ? `${total(filtre)} messages sur ${total(TOUS)}` : "Aucun type coché"}
        </span>
      </p>
    </div>
  );
});
