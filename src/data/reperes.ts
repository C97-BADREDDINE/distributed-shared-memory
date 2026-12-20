// Textes de la page Repères. Les mots sont ceux du rapport ; « → » est toujours dessiné.
import type { BlockState, MessageType, RuleId } from "../engine/types.ts";

type Moment = [chapitre: string, t: number];

/** Tableau 7. `liens` : instant visé et texte du lien. */
export const SCENARIO: { liens: [t: number, texte: string][]; evenement: string; resultat: string }[] = [
  { liens: [[0, "0 s"], [100, "0,1 s"]], evenement: "initialisation aléatoire (0..100) ; réplication N5 → N6", resultat: "valeurs de la figure 1" },
  { liens: [[10000, "10 – 14 s"]], evenement: "N4 lit les cases 0..22 (12..15 en local) et écrit la somme en case 23 chez N6", resultat: "somme = 1185, WRITE_ACK de N6" },
  { liens: [[20000, "20 s"]], evenement: "N1 (case 20) et N2 (case 17) mémorisent le propriétaire", resultat: "N6 et N5 (epoch 0)" },
  { liens: [[30000, "30 – 30,75 s"]], evenement: "N3 lit 5 fois la case 20 ; consec passe de 1/5 à 5/5", resultat: "migration de la case 20 vers N3 (epoch 1)" },
  { liens: [[50000, "50 s"]], evenement: "N1 lit la case 20 en s’adressant à N6 (indice périmé)", resultat: "REDIRECT vers N3, valeur lue" },
  { liens: [[60000, "60 s"]], evenement: "panne franche de N5", resultat: "—" },
  { liens: [[70000, "70 – 75 s"]], evenement: "PING du serveur ; 5 PONG reçus, aucun de N5", resultat: "N5 déclaré en panne ; N6 propriétaire de 16..19 (epoch 1)" },
  { liens: [[85000, "85 – 87,4 s"]], evenement: "N2 interroge N5 (sans réponse), puis le serveur, puis N6", resultat: "lecture 87, écriture 97 confirmée par N6" },
  { liens: [[120000, "120 s"]], evenement: "fin de la simulation", resultat: "annuaire et propriétaires cohérents" },
];
export const PROVENANCE = [
  "Les 179 événements de ce site viennent d’un enregistrement de la simulation sous OMNeT++. L’état des cases entre deux messages est déduit du code source. La règle attribuée à chaque message est un choix de ce site : le rapport ne la donne pas.",
  "Le rapport décrit aussi des cas que cette simulation ne produit pas : une écriture qui invalide les copies d’autres nœuds (figure 3), la réplication d’une écriture sur N6, une requête mise en file (waitQueue), l’expiration d’invalidateTimeout et l’épuisement du ttl.",
];

export const REGLES_CITEES: { regle: RuleId; sujet: string; citation: string; moments: Moment[] }[] = [
  {
    regle: 1, sujet: "lecture et écriture", moments: [["d1", 10000]],
    citation: "« … un nœud n’accède directement qu’à ses propres cases ; pour les autres, il interroge le serveur pour connaître le propriétaire, puis s’adresse à ce dernier »",
  },
  {
    regle: 2, sujet: "cache et invalidation", moments: [["dTest", 87250]],
    citation: "« … une lecture distante laisse une copie locale valide ; avant toute écriture, le propriétaire invalide toutes les copies (copyset) et attend les accusés de réception »",
  },
  {
    regle: 3, sujet: "migration de propriété", moments: [["d2", 30550], ["d3", 50050]],
    citation: "« … après K accès distants consécutifs d’un même nœud sur une case, la propriété lui est transférée, le serveur met à jour l’annuaire et l’ancien propriétaire redirige (REDIRECT) les requêtes périmées »",
  },
  {
    regle: 4, sujet: "", moments: [["réplication", 100], ["reprise", 75000]],
    citation: "« N5 (primaire) maintient une copie à jour de ses cases sur N6 (secours), et le serveur, qui détient l’annuaire, promeut N6 dès qu’il détecte la panne »",
  },
];

/** Tableau 3, puis replicaData du tableau 4. */
export const ETATS: { etat: BlockState | "replicaData"; sens: string }[] = [
  { etat: "OWNER", sens: "le nœud est propriétaire : lecture et écriture directes" },
  { etat: "VALID_CACHE", sens: "copie locale valide obtenue par une lecture distante" },
  { etat: "INVALID", sens: "aucune copie valide : il faut relire chez le propriétaire" },
  { etat: "PENDING_INVALIDATION", sens: "propriétaire en attente des INVALIDATE_ACK avant une écriture" },
  { etat: "MIGRATING", sens: "propriété en cours de transfert vers un autre nœud" },
  { etat: "replicaData", sens: "sur le nœud de secours : copie des cases du nœud répliqué" },
];

/** Tableau 6. Les champs, le nombre et la première arrivée viennent du code et de la trace. */
export const MESSAGES: Record<MessageType, [numero: number, trajet: string, role: string]> = {
  DIR_REQ: [1, "nœud → serveur", "demande du propriétaire d’une case"],
  DIR_REP: [2, "serveur → nœud", "réponse de l’annuaire"],
  DIR_UPDATE: [3, "ancien prop. → serveur", "mise à jour après migration"],
  DIR_UPDATE_ACK: [4, "serveur → ancien prop.", "confirmation de la mise à jour"],
  READ_REQ: [10, "demandeur → prop.", "lecture distante"],
  READ_REPLY: [11, "prop. → demandeur", "valeur lue"],
  WRITE_REQ: [12, "demandeur → prop.", "écriture distante"],
  WRITE_ACK: [13, "prop. → demandeur", "confirmation d’écriture"],
  INVALIDATE: [20, "prop. → copies", "invalidation d’une copie"],
  INVALIDATE_ACK: [21, "copie → prop.", "accusé d’invalidation"],
  MIGRATE: [30, "ancien → nouveau prop.", "transfert de propriété"],
  MIGRATE_ACK: [31, "nouveau → ancien prop.", "accusé de transfert"],
  REDIRECT: [32, "ancien prop. → demandeur", "requête périmée : nouveau propriétaire"],
  REPLICA: [40, "primaire → secours", "réplication d’une case"],
  REPLICA_ACK: [41, "secours → primaire", "accusé de réplication"],
  OWNER_CHANGE: [42, "serveur → secours", "promotion du secours après panne"],
  PING: [50, "serveur → nœuds", "test de vivacité"],
  PONG: [51, "nœud → serveur", "réponse au PING"],
};

export const QUESTIONS: { titre: string; simule: string; moments: Moment[]; citation: string; reponse: string }[] = [
  {
    titre: "Somme par N2 et maximum par N6 en parallèle", simule: "Non simulé.", moments: [],
    citation: "« Le protocole write-invalidate garantit la cohérence de chaque case prise isolément, mais pas l’atomicité d’une suite d’accès. »",
    reponse: "Réponse du rapport : des verrous à deux phases, demandés dans l’ordre croissant des indices.",
  },
  {
    titre: "Demandes de migration simultanées par N2 et N4", simule: "Une seule migration est simulée :", moments: [["d2", 30550]],
    citation: "« … le propriétaire courant est le seul point de sérialisation des transferts de sa case »",
    reponse: "Réponse du rapport : MIGRATING, époque, DIR_UPDATE accepté seulement s’il est plus récent, puis REDIRECT.",
  },
  {
    titre: "Réplication de N5 sur un nœud N7", simule: "Simulé :", moments: [["réplication", 100], ["reprise", 75000]],
    citation: "« … avec seulement deux répliques, un quorum n’apporte aucune tolérance aux pannes pour les écritures »",
    reponse: "Réponse du rapport : primaire–secondaire avec propagation synchrone. N6 tient le rôle de N7.",
  },
];
