// Construit src/data/trace.json : npm run trace
// Enregistré (../recording) : instants, modules, types, champs, causes, lignes affichées.
// Déduit du code C++ (derived.json) : règles, changements d'état.
import { readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { parseTrace } from "../src/engine/trace.ts";
import type { Trace } from "../src/engine/types.ts";
import { parseElog } from "./elog.ts";

const ici = import.meta.dirname;
export const ENREGISTREMENT = join(ici, "..", "..", "recording");
export const SORTIE = join(ici, "..", "src", "data", "trace.json");

type Deduit = Pick<Trace, "params" | "chapters" | "initial"> & {
  events: Pick<Trace["events"][number], "n" | "rule" | "chapter" | "changes">[];
};

export function construire(): Trace {
  const deduit = JSON.parse(readFileSync(join(ici, "derived.json"), "utf8")) as Deduit;
  const journal = parseElog(readFileSync(join(ENREGISTREMENT, "General-#0.elog"), "utf8"));
  if (journal.length !== deduit.events.length + 1) throw new Error("nombre d'événements différent");
  const events = journal.slice(1).map((r, i) => {
    const d = deduit.events[i]!;
    const m = r.received;
    if (!m || d.n !== r.n) throw new Error(`événement ${r.n} sans correspondance`);
    return {
      n: r.n,
      t: r.t,
      at: r.at,
      kind: m.network ? "message" : "timer",
      type: m.type,
      ...(m.network ? { src: m.src, sent: journal[r.cause]!.t } : {}),
      cause: r.cause === 0 ? null : r.cause,
      rule: d.rule,
      chapter: d.chapter,
      ...(m.network ? { fields: m.fields } : {}),
      changes: d.changes,
      log: r.log,
      // N5 ne traite plus rien après sa panne.
      ...(r.at === "N5" && r.t > deduit.params.tCrash! ? { ignored: true } : {}),
    };
  });
  return parseTrace({
    schema: "dsm-trace/1",
    source: {
      kind: "recorded",
      recorded: ["n", "t", "at", "type", "src", "sent", "cause", "fields", "log"],
      derived: ["rule", "chapter", "changes", "initial"],
    },
    linkDelay: 50,
    end: deduit.params.simTimeLimit,
    params: deduit.params,
    chapters: deduit.chapters,
    initial: deduit.initial,
    events,
  });
}

/** Un événement par ligne : le fichier peut se lire et se comparer. */
export function ecrire({ initial, events, ...tete }: Trace): string {
  const cle = ([c, v]: [string, unknown]) => `${JSON.stringify(c)}: ${JSON.stringify(v)}`;
  return [
    "{",
    ...Object.entries(tete).map((x) => ` ${cle(x)},`),
    ' "initial": {',
    Object.entries(initial).map((x) => `  ${cle(x)}`).join(",\n"),
    " },",
    ' "events": [',
    events.map((e) => `  ${JSON.stringify(e)}`).join(",\n"),
    " ]",
    "}",
    "",
  ].join("\n");
}

if (import.meta.main) {
  const trace = construire();
  writeFileSync(SORTIE, ecrire(trace));
  console.log(`${trace.events.length} événements écrits dans src/data/trace.json`);
}
