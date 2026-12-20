// Lecture du journal d'événements d'OMNeT++ 6.5 (.elog) pour ce projet.
import type { MessageFields, ModuleId } from "../src/engine/types.ts";

export interface SentMessage {
  type: string;
  /** Faux pour un temporisateur, que le module s'envoie à lui-même. */
  network: boolean;
  src: ModuleId;
  dst: ModuleId;
  arrival: number;
  fields: MessageFields | null;
}
export interface RecordedEvent {
  n: number;
  t: number;
  at: ModuleId;
  /** Événement qui a envoyé le message reçu ; 0 pour l'initialisation. */
  cause: number;
  received: SentMessage | null;
  log: string[];
  sends: SentMessage[];
}

const ms = (secondes: string) => Math.round(Number(secondes) * 1000);
const module = (i: number) => (i === 0 ? "S" : `N${i}`) as ModuleId;

function contenu(detail: string) {
  const lire = (nom: string) => {
    const m = new RegExp(`\\bint ${nom} = (-?\\d+)`).exec(detail.replaceAll("\\n", "\n"));
    if (!m) throw new Error(`champ ${nom} absent : ${detail}`);
    return Number(m[1]);
  };
  const fields: MessageFields = {
    index: lire("index"),
    value: lire("value"),
    ownerId: lire("ownerId"),
    epoch: lire("epoch"),
    reqId: lire("reqId"),
    ttl: lire("ttl"),
    copyset: [...detail.matchAll(/int copyset\[\d+\] = (-?\d+)/g)].map((m) => Number(m[1])),
  };
  return { fields, src: module(lire("srcId")), dst: module(lire("dstId")) };
}

export function parseElog(texte: string): RecordedEvent[] {
  const evenements: RecordedEvent[] = [];
  const enRoute = new Map<string, SentMessage>();
  const modules = new Map<string, ModuleId>();
  for (const ligne of texte.split(/\r?\n/)) {
    const courant = evenements.at(-1);
    let m: RegExpExecArray | null;
    if ((m = /^MC id (\d+) .* n (?:noeud\[(\d)\]|(serveur))(?: |$)/.exec(ligne))) {
      modules.set(m[1]!, m[3] ? "S" : module(Number(m[2]) + 1));
    } else if ((m = /^E # (\d+) t (\S+) m (\d+) ce (-?\d+) msg (-?\d+)/.exec(ligne))) {
      const n = Number(m[1]);
      const at = modules.get(m[3]!);
      if (!at && n > 0) throw new Error(`événement ${n} : module ${m[3]} inconnu`);
      evenements.push({
        n,
        t: ms(m[2]!),
        at: at ?? "S", // l'événement 0 est l'initialisation du réseau entier
        cause: Number(m[4]),
        received: enRoute.get(m[5]!) ?? null,
        log: [],
        sends: [],
      });
    } else if ((m = /^ES id (\d+) .*? c (\S+) n (\S+) sm (\d+) .*? at (\S+) d "(.*)"/.exec(ligne))) {
      const network = m[2] === "DSMMessage";
      const emetteur = modules.get(m[4]!)!;
      const qui = network ? contenu(m[6]!) : { fields: null, src: emetteur, dst: emetteur };
      const envoi: SentMessage = { type: m[3]!, network, arrival: ms(m[5]!), ...qui };
      enRoute.set(m[1]!, envoi);
      courant!.sends.push(envoi);
    } else if (ligne.startsWith("- ")) {
      courant!.log.push(ligne.slice(2).replace(/^\[INFO\]\t/, ""));
    }
  }
  return evenements;
}
