import { stepsOf } from "../engine/steps.ts";
import { MESSAGE_TYPES, MODULES } from "../engine/types.ts";
import type { MessageType, ModuleId, RuleId, SimEvent, Trace } from "../engine/types.ts";
import { nomModule } from "./format.ts";
import { nomDe } from "./labels.ts";

/** Types cochés dans le filtre. */
export type Filtre = ReadonlySet<MessageType>;
export const TOUS: Filtre = new Set(MESSAGE_TYPES);

/** Une ligne : les événements de même type arrivés au même instant. */
export interface Ligne {
  t: number;
  type: SimEvent["type"];
  /** null pour un temporisateur. */
  message: MessageType | null;
  rule: RuleId | null;
  nom: string;
  nombre: number;
  de: string;
  /** null pour un temporisateur : il ne va nulle part. */
  vers: string | null;
  n: number[];
}

/** "N1, N2", ou "4 nœuds" quand la liste serait trop longue. */
function liste(modules: ModuleId[]): string {
  const m = MODULES.filter((x) => modules.includes(x));
  return m.length > 2 ? `${m.length} nœuds` : m.map(nomModule).join(", ");
}

export function journalDe(trace: Trace): Ligne[] {
  return stepsOf(trace).flatMap(({ t, events }) =>
    [...new Set(events.map((e) => e.type))].map((type): Ligne => {
      const groupe = events.filter((e) => e.type === type);
      const messages = groupe.filter((e) => e.kind === "message");
      const communs = { t, type, rule: groupe[0]!.rule, nombre: groupe.length, n: groupe.map((e) => e.n) };
      return messages.length
        ? {
            ...communs,
            message: messages[0]!.type,
            nom: nomDe(messages[0]!.type, messages.map((m) => m.fields.index)),
            de: liste(messages.map((m) => m.src)),
            vers: liste(messages.map((m) => m.at)),
          }
        : { ...communs, message: null, nom: type, de: liste(groupe.map((e) => e.at)), vers: null };
    }),
  );
}

/** Le filtre porte sur les messages. Les temporisateurs, repères du scénario, restent. */
export const visible = (l: Ligne, filtre: Filtre) => l.message === null || filtre.has(l.message);

/** Instants où s'arrêtent les boutons de pas : ceux qui ont une ligne visible, le début et la fin. */
export function arretsDe(trace: Trace, lignes: readonly Ligne[], filtre: Filtre): number[] {
  return [...new Set([0, ...lignes.filter((l) => visible(l, filtre)).map((l) => l.t), trace.end])];
}

export function compterParType(trace: Trace): Record<MessageType, number> {
  const r = Object.fromEntries(MESSAGE_TYPES.map((m) => [m, 0])) as Record<MessageType, number>;
  for (const e of trace.events) if (e.kind === "message") r[e.type]++;
  return r;
}
