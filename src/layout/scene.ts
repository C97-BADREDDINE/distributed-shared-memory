// Ce que la page décrit à l'instant t : le dernier pas, ou un silence.
import { isFast } from "../engine/timeline.ts";
import { silencesOf, stepsOf } from "../engine/steps.ts";
import type { Silence, Step } from "../engine/steps.ts";
import { splitKey } from "../engine/trace.ts";
import type { ModuleId, Trace } from "../engine/types.ts";

export interface Scene {
  /** null avant le premier pas. */
  pas: Step | null;
  /** Silence en cours. L'instant où il commence appartient encore au pas. */
  silence: Silence | null;
  /** Une des 18 lectures identiques de d1. */
  rapide: boolean;
  /** Cases concernées, puis cases changées dans chaque module. */
  cases: number[];
  changees: { module: ModuleId; cases: number[] }[];
}

export function scenesDe(trace: Trace): (t: number) => Scene {
  const pas = stepsOf(trace);
  const silences = silencesOf(trace);
  const scenes = pas.map((p): Scene => {
    const parModule = new Map<ModuleId, number[]>();
    for (const e of p.events) {
      const cases = Object.keys(e.changes).flatMap((cle) => {
        const [nom, i] = splitKey(cle);
        return i === null || nom === "nodeAlive" || nom === "pongReceived" ? [] : [i];
      });
      if (cases.length) parModule.set(e.at, [...(parModule.get(e.at) ?? []), ...cases]);
    }
    const desMessages = p.events.flatMap((e) => (e.kind === "message" && e.fields.index >= 0 ? [e.fields.index] : []));
    return {
      pas: p,
      silence: null,
      rapide: isFast(p.t),
      cases: [...new Set([...desMessages, ...[...parModule.values()].flat()])],
      changees: [...parModule].map(([module, cases]) => ({ module, cases: [...new Set(cases)] })),
    };
  });
  const desSilences = new Map(
    silences.map((s): [Silence, Scene] => [
      s,
      { pas: pas.findLast((p) => p.t <= s.from) ?? null, silence: s, rapide: false, cases: [], changees: [] },
    ]),
  );
  // Le même objet est rendu jusqu'au pas suivant : la mémoire n'est redessinée qu'aux pas.
  return (t) => {
    const s = silences.find((x) => (x.from < t || x.from === 0) && (t < x.to || x.to === trace.end));
    return s ? desSilences.get(s)! : scenes.findLast((x) => x.pas!.t <= t)!;
  };
}
