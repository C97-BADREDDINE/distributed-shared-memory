import type { MessageEvent, SimEvent, Trace } from "./types.ts";

/** Un instant où il se passe au moins une chose. */
export interface Step {
  t: number;
  events: SimEvent[];
}
export interface Silence {
  from: number;
  to: number;
}

export function stepsOf(trace: Trace): Step[] {
  const pas: Step[] = [];
  for (const e of trace.events) {
    const dernier = pas.at(-1);
    if (dernier?.t === e.t) dernier.events.push(e);
    else pas.push({ t: e.t, events: [e] });
  }
  return pas;
}

/** Périodes sans aucun message en route, plus longues qu'un trajet. */
export function silencesOf(trace: Trace): Silence[] {
  const instants = [0, ...stepsOf(trace).map((p) => p.t), trace.end];
  return instants.slice(1).flatMap((to, i) => {
    const from = instants[i]!;
    return to - from > trace.linkDelay ? [{ from, to }] : [];
  });
}

export interface InFlight {
  message: MessageEvent;
  /** 0 au départ, 1 à l'arrivée. */
  progress: number;
}

/** Messages partis et pas encore arrivés, ou qui arrivent juste à l'instant t. */
export function inFlight(trace: Trace, t: number): InFlight[] {
  return trace.events.flatMap((e) =>
    e.kind === "message" && e.sent < t && t <= e.t
      ? [{ message: e, progress: (t - e.sent) / (e.t - e.sent) }]
      : [],
  );
}
