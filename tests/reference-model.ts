// Deuxième version de Noeud.cc et Serveur.cc, pour les tests seulement.
// Elle ne lit ni trace.json ni derived.json : seulement les valeurs INIT et les messages enregistrés.
import { CASES, NODES } from "../src/engine/types.ts";
import type { CaseState, MessageFields, ModuleId, NodeId, NodeState, SimState } from "../src/engine/types.ts";
import type { RecordedEvent } from "../tools/elog.ts";

export interface Send {
  type: string;
  src: ModuleId;
  dst: ModuleId;
  fields: MessageFields;
}
interface Op {
  write: boolean;
  index: number;
  value: number;
  reqId: number;
  ttl: number;
  phase: "WAIT_DIR" | "WAIT_DATA";
  target: number;
}
interface Pending {
  requester: number;
  value: number;
  acks: Set<number>;
  reqId: number;
  migrate: boolean;
}

const K = 5;
const REDIRECT_TTL = 3;
const PRIMAIRE = 5;
const SECOURS = 6;
const cases = Array.from({ length: CASES }, (_, c) => c);
const tri = (s: Iterable<number>) => [...s].sort((a, b) => a - b);
const module = (i: number) => (i === 0 ? "S" : `N${i}`) as ModuleId;
export const numero = (m: ModuleId) => (m === "S" ? 0 : Number(m[1]));

class Noeud {
  readonly id: number;
  crashed = false;
  op: Op | null = null;
  nextReqId = 1;
  state: CaseState["state"][] = cases.map(() => "INVALID");
  data = cases.map(() => 0);
  epoch = cases.map(() => 0);
  copyset = cases.map(() => new Set<number>());
  last = cases.map(() => -1);
  count = cases.map(() => 0);
  hint = cases.map((): [number, number] => [-1, 0]);
  redirect = cases.map(() => -1);
  replica = new Map<number, number>();
  pending = new Map<number, Pending>();
  queued = cases.map(() => 0);

  constructor(id: number, valeurs: number[]) {
    this.id = id;
    valeurs.forEach((v, i) => {
      const c = 4 * (id - 1) + i;
      this.data[c] = v;
      this.state[c] = "OWNER";
    });
  }
}

export class ReferenceModel {
  private noeuds: Noeud[];
  private annuaire = cases.map((c): [number, number] => [Math.floor(c / 4) + 1, 0]);
  private alive = [1, 2, 3, 4, 5, 6].map(() => true);
  private pong = [1, 2, 3, 4, 5, 6].map(() => false);
  private envois: Send[] = [];
  private d1Step = 24;
  private d1Sum = 0;
  private d2Reads = K;
  private dTestStep = 2;

  constructor(init: RecordedEvent) {
    this.noeuds = [1, 2, 3, 4, 5, 6].map((i) => {
      const ligne = init.log.find((l) => l.includes(`[N${i}] INIT cases`));
      const valeurs = /= \[(.*)\]/.exec(ligne ?? "");
      if (!valeurs) throw new Error(`ligne INIT de N${i} absente`);
      return new Noeud(i, valeurs[1]!.split(", ").map(Number));
    });
  }

  /** Traite un événement enregistré et rend les messages que le code enverrait. */
  handle(e: RecordedEvent): Send[] {
    this.envois = [];
    const m = e.received!;
    const ici = numero(e.at);
    if (ici === 0) this.serveur(m.type, numero(m.src), m.fields);
    else {
      const n = this.noeuds[ici - 1]!;
      if (!n.crashed) {
        if (m.network) this.message(n, m.type, numero(m.src), m.fields!);
        else this.timer(n, m.type);
      }
    }
    return this.envois;
  }

  private send(type: string, src: number, dst: number, f: Partial<MessageFields> = {}) {
    const defaut = { index: -1, value: 0, ownerId: -1, epoch: 0, reqId: 0, ttl: 3, copyset: [] };
    this.envois.push({ type, src: module(src), dst: module(dst), fields: { ...defaut, ...f } });
  }

  // ---- Serveur.cc
  private serveur(type: string, src: number, f: MessageFields | null) {
    if (type === "timerD4") {
      this.pong.fill(false);
      this.alive.forEach((vivant, i) => vivant && this.send("PING", 0, i + 1));
    } else if (type === "timerPingTimeout") {
      this.alive.forEach((vivant, i) => {
        if (vivant && !this.pong[i]) {
          this.alive[i] = false;
          this.failover(i + 1);
        }
      });
    } else if (type === "PONG") this.pong[src - 1] = true;
    else {
      const { index, ownerId, epoch, reqId } = f!;
      if (type === "DIR_UPDATE" && epoch > this.annuaire[index]![1]) this.annuaire[index] = [ownerId, epoch];
      const [o, e] = this.annuaire[index]!;
      this.send(type === "DIR_REQ" ? "DIR_REP" : "DIR_UPDATE_ACK", 0, src, { index, ownerId: o, epoch: e, reqId });
    }
  }
  private failover(mort: number) {
    if (mort !== PRIMAIRE || !this.alive[SECOURS - 1]) return;
    this.annuaire.forEach(([proprietaire, epoch], index) => {
      if (proprietaire !== mort) return;
      this.annuaire[index] = [SECOURS, epoch + 1];
      this.send("OWNER_CHANGE", 0, SECOURS, { index, ownerId: SECOURS, epoch: epoch + 1 });
    });
  }

  // ---- Noeud.cc
  private timer(n: Noeud, type: string) {
    switch (type) {
      case "timerInitReplica":
        for (let c = 4 * (n.id - 1); c < 4 * n.id; c++) {
          this.send("REPLICA", n.id, SECOURS, { index: c, value: n.data[c]!, epoch: n.epoch[c]! });
        }
        return;
      case "timerD1":
        this.d1Step = 0;
        this.d1Sum = 0;
        return this.lire(n, 0);
      case "timerTHint":
        return this.send("DIR_REQ", n.id, 0, { index: n.id === 1 ? 20 : 17, reqId: -1 });
      case "timerD2":
        this.d2Reads = 0;
        return this.lire(n, 20, true);
      case "timerD3":
        return this.lire(n, 20);
      case "timerTCrash":
        n.crashed = true;
        n.pending.clear();
        return;
      case "timerDTest":
        this.dTestStep = 0;
        return this.lire(n, 17);
      case "timerOpTimeout":
        if (n.op?.phase === "WAIT_DATA") {
          n.hint[n.op.index] = [-1, 0];
          this.demanderAnnuaire(n, n.op);
        }
        return;
      default:
        throw new Error(`temporisateur inattendu : ${type}`);
    }
  }

  private lire(n: Noeud, c: number, sansCache = false) {
    if (n.state[c] === "OWNER" || (!sansCache && n.state[c] === "VALID_CACHE")) {
      this.fini(n, c, n.data[c]!, false);
    } else this.demarrer(n, c, false, 0);
  }
  private ecrire(n: Noeud, c: number, v: number) {
    if (n.state[c] === "OWNER") this.ecrireProprietaire(n, c, { requester: n.id, value: v, reqId: 0, migrate: false });
    else this.demarrer(n, c, true, v);
  }
  private demarrer(n: Noeud, index: number, write: boolean, value: number) {
    const op: Op = { write, index, value, reqId: n.nextReqId++, ttl: REDIRECT_TTL, phase: "WAIT_DIR", target: -1 };
    n.op = op;
    const indice = n.hint[index]![0];
    if (indice !== -1 && indice !== n.id) this.demanderDonnee(n, op, indice);
    else this.demanderAnnuaire(n, op);
  }
  private demanderAnnuaire(n: Noeud, op: Op) {
    op.phase = "WAIT_DIR";
    this.send("DIR_REQ", n.id, 0, { index: op.index, reqId: op.reqId });
  }
  private demanderDonnee(n: Noeud, op: Op, cible: number) {
    op.phase = "WAIT_DATA";
    op.target = cible;
    const { index, value, reqId, ttl } = op;
    this.send(op.write ? "WRITE_REQ" : "READ_REQ", n.id, cible, { index, value, reqId, ttl });
  }

  private message(n: Noeud, type: string, src: number, f: MessageFields) {
    const { index: c, value, epoch, ownerId, reqId } = f;
    const occupe = n.state[c] === "PENDING_INVALIDATION" || n.state[c] === "MIGRATING";
    const attendu = n.op?.reqId === reqId;
    switch (type) {
      case "DIR_REP":
        n.hint[c] = [ownerId, epoch];
        if (reqId !== -1 && attendu && n.op!.phase === "WAIT_DIR") this.demanderDonnee(n, n.op!, ownerId);
        return;
      case "READ_REQ":
      case "WRITE_REQ": {
        if (occupe) {
          n.queued[c]!++;
          return;
        }
        if (n.state[c] !== "OWNER") {
          return this.send("REDIRECT", n.id, src, { index: c, ownerId: n.redirect[c]!, epoch: n.epoch[c]!, reqId });
        }
        if (type === "READ_REQ") {
          this.send("READ_REPLY", n.id, src, { index: c, value: n.data[c]!, epoch: n.epoch[c]!, reqId });
          n.copyset[c]!.add(src);
          if (this.compter(n, c, src)) this.migrer(n, c, src);
        } else {
          const migrate = this.compter(n, c, src);
          this.ecrireProprietaire(n, c, { requester: src, value, reqId, migrate });
        }
        return;
      }
      case "READ_REPLY":
        if (!attendu || n.op!.write) return;
        n.data[c] = value;
        n.epoch[c] = epoch;
        if (n.state[c] !== "OWNER") n.state[c] = "VALID_CACHE";
        n.op = null;
        return this.fini(n, c, value, false);
      case "WRITE_ACK":
        if (!attendu || !n.op!.write) return;
        n.op = null;
        return this.fini(n, c, value, true);
      case "REDIRECT":
        if (!attendu) return;
        n.op!.ttl--;
        if (ownerId !== -1 && n.op!.ttl > 0) {
          n.hint[c] = [ownerId, epoch];
          this.demanderDonnee(n, n.op!, ownerId);
        } else {
          n.hint[c] = [-1, 0];
          this.demanderAnnuaire(n, n.op!);
        }
        return;
      case "INVALIDATE":
        if (n.state[c] === "VALID_CACHE") n.state[c] = "INVALID";
        return this.send("INVALIDATE_ACK", n.id, src, { index: c, epoch });
      case "INVALIDATE_ACK": {
        const p = n.pending.get(c);
        if (!p) return;
        p.acks.delete(src);
        if (p.acks.size === 0) this.finirEcriture(n, c, p);
        return;
      }
      case "MIGRATE":
        n.data[c] = value;
        n.epoch[c] = epoch;
        n.state[c] = "OWNER";
        n.redirect[c] = -1;
        this.remettreCompteur(n, c);
        n.copyset[c] = new Set(f.copyset);
        return this.send("MIGRATE_ACK", n.id, src, { index: c, epoch });
      case "MIGRATE_ACK":
        if (n.state[c] !== "MIGRATING") return;
        return this.send("DIR_UPDATE", n.id, 0, { index: c, ownerId: n.redirect[c]!, epoch: n.epoch[c]! });
      case "DIR_UPDATE_ACK":
        if (n.state[c] !== "MIGRATING") return;
        n.state[c] = "VALID_CACHE";
        n.copyset[c]!.clear();
        return this.remettreCompteur(n, c);
      case "REPLICA":
        n.replica.set(c, value);
        return this.send("REPLICA_ACK", n.id, src, { index: c, epoch });
      case "REPLICA_ACK":
        if (n.pending.has(c)) throw new Error("écriture répliquée : absente de ce scénario");
        return;
      case "OWNER_CHANGE": {
        if (!n.replica.has(c)) return;
        n.data[c] = n.replica.get(c)!;
        n.epoch[c] = epoch;
        n.redirect[c] = -1;
        n.state[c] = "PENDING_INVALIDATION";
        const acks = new Set([1, 2, 3, 4, 5, 6].filter((p) => p !== n.id && p !== PRIMAIRE));
        for (const p of acks) this.send("INVALIDATE", n.id, p, { index: c, epoch });
        n.pending.set(c, { requester: -1, value: n.data[c]!, acks, reqId: 0, migrate: false });
        return;
      }
      case "PING":
        return this.send("PONG", n.id, 0);
      default:
        throw new Error(`message inattendu : ${type}`);
    }
  }

  private compter(n: Noeud, c: number, demandeur: number) {
    n.count[c] = n.last[c] === demandeur ? n.count[c]! + 1 : 1;
    n.last[c] = demandeur;
    return n.count[c]! >= K;
  }
  private remettreCompteur(n: Noeud, c: number) {
    n.last[c] = -1;
    n.count[c] = 0;
  }
  private migrer(n: Noeud, c: number, vers: number) {
    n.state[c] = "MIGRATING";
    n.redirect[c] = vers;
    n.epoch[c]!++;
    const copyset = new Set(n.copyset[c]);
    copyset.delete(vers);
    copyset.add(n.id);
    this.send("MIGRATE", n.id, vers, { index: c, value: n.data[c]!, epoch: n.epoch[c]!, copyset: tri(copyset) });
  }
  private ecrireProprietaire(n: Noeud, c: number, e: Omit<Pending, "acks">) {
    if (n.id === PRIMAIRE) throw new Error("écriture chez N5 : absente de ce scénario");
    const acks = new Set(n.copyset[c]);
    acks.delete(n.id);
    const p: Pending = { ...e, acks };
    if (acks.size === 0) return this.finirEcriture(n, c, p);
    n.state[c] = "PENDING_INVALIDATION";
    for (const a of tri(acks)) this.send("INVALIDATE", n.id, a, { index: c, epoch: n.epoch[c]! });
    n.pending.set(c, p);
  }
  private finirEcriture(n: Noeud, c: number, p: Pending) {
    n.pending.delete(c);
    n.state[c] = "OWNER";
    n.copyset[c]!.clear();
    if (p.requester === -1) return;
    n.data[c] = p.value;
    if (p.requester === n.id) return this.fini(n, c, p.value, true);
    this.send("WRITE_ACK", n.id, p.requester, { index: c, value: p.value, reqId: p.reqId });
    if (p.migrate) this.migrer(n, c, p.requester);
  }

  /** Scénario : onOperationComplete. */
  private fini(n: Noeud, c: number, v: number, ecriture: boolean) {
    if (n.id === 4 && this.d1Step <= 23) {
      if (!ecriture && c === this.d1Step) {
        this.d1Sum += v;
        this.d1Step++;
        if (this.d1Step < 23) this.lire(n, this.d1Step);
        else this.ecrire(n, 23, this.d1Sum);
      } else if (ecriture && c === 23) this.d1Step = 24;
    } else if (n.id === 3 && this.d2Reads < K) {
      if (++this.d2Reads < K) this.lire(n, 20, true);
    } else if (n.id === 2 && c === 17) {
      if (!ecriture && this.dTestStep === 0) {
        this.dTestStep = 1;
        this.ecrire(n, 17, v + 10);
      } else if (ecriture && this.dTestStep === 1) this.dTestStep = 2;
    }
  }

  /** Même forme que le moteur, pour comparer toutes les variables. */
  snapshot(): SimState {
    const parNoeud = <T>(f: (i: number) => T) =>
      Object.fromEntries(NODES.map((m, i) => [m, f(i)])) as Record<NodeId, T>;
    return {
      server: {
        annuaire: this.annuaire.map(([o, e]) => [o, e]),
        nodeAlive: parNoeud((i) => this.alive[i]!),
        pongReceived: parNoeud((i) => this.pong[i]!),
      },
      nodes: parNoeud((i): NodeState => {
        const n = this.noeuds[i]!;
        return {
          isCrashed: n.crashed,
          currentOp: n.op && [n.op.write, n.op.index, n.op.phase, n.op.target, n.op.ttl],
          cases: cases.map((c): CaseState => {
            const p = n.pending.get(c);
            return {
              state: n.state[c]!,
              data: n.data[c]!,
              epoch: n.epoch[c]!,
              copyset: tri(n.copyset[c]!),
              consec: [n.last[c]!, n.count[c]!],
              ownerHint: [...n.hint[c]!],
              redirectTarget: n.redirect[c]!,
              replicaData: n.replica.get(c) ?? null,
              waitQueue: n.queued[c]!,
              pendingWrites: p ? { requesterId: p.requester, newValue: p.value, remainingAcks: tri(p.acks) } : null,
            };
          }),
          ...(n.id === 4 ? { d1Sum: this.d1Sum } : {}),
        };
      }),
    };
  }
}
