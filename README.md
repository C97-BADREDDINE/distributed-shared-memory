# DSM Replay

Rejoue pas à pas, dans le navigateur, une simulation de mémoire partagée distribuée (DSM) enregistrée sous OMNeT++.

Migration de la case 20 vers N3, à 30,6 s :

![Diagramme circulaire et mémoire à 30,6 s](docs/migration.png)

N6 remplace N5 en panne, à 75,1 s :

![Diagramme circulaire et mémoire à 75,1 s](docs/reprise.png)

| Commande | Effet |
|---|---|
| `npm install --ignore-scripts` | Installe les outils, une seule fois |
| `npm run dev` | Ouvre le site pendant le développement |
| `npm run build` | Vérifie les types, puis écrit `dist/index.html` |
| `npm test` | Construit, puis lance tous les tests |
| `npx playwright test pages.spec explore.spec reperes.spec --update-snapshots=all` | Refait les 49 images de référence, à regarder une par une ensuite |

Pour montrer le site : ouvrir `dist/index.html` par double-clic. Il ne dépend d'aucun autre fichier.

Pour ouvrir un instant précis : ajouter `#t=30.6` à l'adresse.

Les images de `tests/references` ne sont comparables que sur l'ordinateur qui les a faites : elles ne sont pas dans ce dépôt. Après un clonage, la commande ci-dessus les crée.

Certains tests comparent le site au brouillon des légendes et à l'enregistrement d'origine, dans deux dossiers voisins, `checkpoint-3` et `recording`, qui ne sont pas dans ce dépôt. Sans eux, ces tests échouent ; le site se construit et fonctionne normalement.
