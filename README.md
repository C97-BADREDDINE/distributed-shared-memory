# Mémoire partagée distribuée

Une mémoire partagée distribuée (DSM) donne à plusieurs machines l’illusion d’une mémoire commune, alors qu’elles n’échangent que des messages. Ce site rejoue, message par message, la simulation OMNeT++ d’un protocole DSM : un serveur, six nœuds et 24 cases partagées.

## Le problème et la réponse du protocole

| Problème | Réponse |
|---|---|
| **Trouver la donnée.** Une case n’est accessible directement que chez son propriétaire. | Le serveur tient l’annuaire des propriétaires. Le nœud l’interroge, puis s’adresse au propriétaire. |
| **Garder des copies justes.** Une copie locale devient fausse dès que la case est modifiée ailleurs. | Avant d’écrire, le propriétaire invalide toutes les copies et attend les accusés de réception. |
| **Rapprocher la donnée.** Un nœud qui utilise sans cesse une case distante paie le trajet à chaque accès. | Après cinq accès consécutifs, la propriété migre vers ce nœud. Les requêtes périmées sont redirigées. |
| **Survivre à une panne.** Les cases d’un nœud arrêté deviennent inaccessibles. | N5 réplique ses cases sur N6. Le serveur détecte la panne et promeut N6. |

## Ce que montre le site

- Les 168 messages de la simulation, en lecture continue ou pas à pas, en avant et en arrière.
- L’annuaire et la mémoire des six nœuds à chaque instant.
- La règle appliquée et une explication à chaque étape.
- Un journal, un filtre par type de message et un inspecteur.

## Utilisation

```
npm install --ignore-scripts
npm run build
```

Ouvrir ensuite `dist/index.html` par double-clic : il ne dépend d’aucun autre fichier. Ajouter `#t=30.6` à l’adresse ouvre un instant précis.

| Commande | Effet |
|---|---|
| `npm run dev` | Ouvre le site pendant le développement |
| `npm test` | Construit, puis lance tous les tests |
| `npx playwright test pages.spec explore.spec reperes.spec --update-snapshots=all` | Crée les images de référence, propres à chaque ordinateur |

Le moteur de simulation (`src/engine`) est en TypeScript pur, sans dépendance à l’interface React. L’état affiché est vérifié après chacun des 179 événements enregistrés.

Certains tests ont besoin de l’enregistrement d’origine et des textes de référence, qui ne sont pas dans ce dépôt. Sans eux, ces tests échouent ; le site se construit et fonctionne normalement.
