// Contrat du moteur. Les noms sont ceux du code C++ (Noeud.h, Serveur.h, DSMMessage.msg).

export type NodeId = "N1" | "N2" | "N3" | "N4" | "N5" | "N6";
export type ModuleId = "S" | NodeId;
export type BlockState = "OWNER" | "VALID_CACHE" | "INVALID" | "PENDING_INVALIDATION" | "MIGRATING";
/** 4 : masquage de panne. */
export type RuleId = 1 | 2 | 3 | 4;

export const NODES = ["N1", "N2", "N3", "N4", "N5", "N6"] as const satisfies readonly NodeId[];
export const MODULES = ["S", ...NODES] as const satisfies readonly ModuleId[];
export const CASES = 24;

/** Les 18 types de messages du protocole. */
export const MESSAGE_TYPES = [
  "DIR_REQ", "DIR_REP", "DIR_UPDATE", "DIR_UPDATE_ACK",
  "READ_REQ", "READ_REPLY", "WRITE_REQ", "WRITE_ACK",
  "INVALIDATE", "INVALIDATE_ACK",
  "MIGRATE", "MIGRATE_ACK", "REDIRECT",
  "REPLICA", "REPLICA_ACK", "OWNER_CHANGE",
  "PING", "PONG",
] as const;
export type MessageType = (typeof MESSAGE_TYPES)[number];

export const TIMER_TYPES = [
  "timerInitReplica", "timerD1", "timerTHint", "timerD2", "timerD3",
  "timerTCrash", "timerD4", "timerPingTimeout", "timerDTest", "timerOpTimeout",
] as const;
export type TimerType = (typeof TIMER_TYPES)[number];

export interface MessageFields {
  index: number;
  value: number;
  ownerId: number;
  epoch: number;
  reqId: number;
  ttl: number;
  copyset: number[];
}

interface EventBase {
  /** Numéro de l'événement dans OMNeT++. */
  n: number;
  /** Instant en millisecondes. */
  t: number;
  /** Module où l'événement a lieu : lui seul change d'état. */
  at: ModuleId;
  /** Événement qui a envoyé ce message ou armé ce temporisateur. */
  cause: number | null;
  rule: RuleId | null;
  chapter: string;
  /** Nouvelles valeurs, par exemple "state[20]": "OWNER". */
  changes: Record<string, unknown>;
  log: string[];
}
export interface MessageEvent extends EventBase {
  kind: "message";
  type: MessageType;
  src: ModuleId;
  sent: number;
  fields: MessageFields;
  /** Reçu par N5 après sa panne. */
  ignored?: true;
}
export interface TimerEvent extends EventBase {
  kind: "timer";
  type: TimerType;
}
export type SimEvent = MessageEvent | TimerEvent;

export interface Chapter {
  id: string;
  from: number;
  to: number;
}

export interface Trace {
  schema: "dsm-trace/1";
  source: { kind: "recorded"; recorded: string[]; derived: string[] };
  linkDelay: number;
  end: number;
  params: Record<string, number>;
  chapters: Chapter[];
  initial: Record<ModuleId, Record<string, unknown>>;
  events: SimEvent[];
}

export interface PendingWrite {
  /** -1 : promotion de N6, sans demandeur. */
  requesterId: number;
  newValue: number;
  remainingAcks: number[];
}
/** Une case dans un nœud. */
export interface CaseState {
  state: BlockState;
  data: number;
  epoch: number;
  copyset: number[];
  /** lastRequester (-1 si aucun) et consecCount. */
  consec: [node: number, count: number];
  ownerHint: [node: number, epoch: number];
  redirectTarget: number;
  replicaData: number | null;
  waitQueue: number;
  pendingWrites: PendingWrite | null;
}
export type Operation = [write: boolean, index: number, phase: string, target: number, ttl: number];
export interface NodeState {
  isCrashed: boolean;
  currentOp: Operation | null;
  cases: CaseState[];
  /** N4 seulement. */
  d1Sum?: number;
}
export interface ServerState {
  annuaire: [owner: number, epoch: number][];
  nodeAlive: Record<NodeId, boolean>;
  pongReceived: Record<NodeId, boolean>;
}
export interface SimState {
  server: ServerState;
  nodes: Record<NodeId, NodeState>;
}
