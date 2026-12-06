# Vérifications de la livraison

Le 4 décembre 2026, le Front corrigé a été compilé avec Vite. La suite comporte quinze tests portant sur les API, les paniers par compte, les identités et le formulaire de paiement fictif. L’audit npm de la première livraison après mise à jour de React Router a renvoyé zéro vulnérabilité connue. Les dépendances restent identiques dans ce correctif. La présence des quinze images référencées par le catalogue a été contrôlée.

Les tests lancent quatre vrais serveurs HTTP et utilisent des bases SQLite temporaires. Ils vérifient le catalogue de quinze produits, la clé d’API, les entrées invalides, l’idempotence concurrente, le conflit de corps, la propriété des paiements et reçus, les rôles, la persistance après redémarrage, le refus 402 rejouable, l’achat complet, le seuil de stock, les réservations concurrentes, la libération unique, la reprise après panne de Stock et les droits de modification du catalogue.

L’accueil et le catalogue de la première livraison ont été inspectés dans Chrome sur le poste local, avec chargement des données depuis les API. Sur le Front corrigé, le catalogue visiteur affiche les liens de connexion avant achat. La vérification visuelle complète du formulaire corrigé a été limitée par les erreurs de capture de fenêtre du navigateur. Les tests couvrent la séparation des clés de panier, l’identité du compte, les champs fictifs et les échanges API. La vérification visuelle ne constitue pas un test complet de chaque formulaire et format d’écran.

Les bases PostgreSQL, MySQL et Azure SQL ainsi que la connexion Microsoft Entra ID restent à tester avec les ressources et identifiants des deux membres du projet. Les Dockerfiles sont fournis, et le workflow GitHub Actions prévoit leurs constructions. Le moteur Docker local étant arrêté pendant la préparation, leurs builds n’ont pas été exécutés sur ce poste.

Cette livraison contient du code source et les instructions nécessaires à sa configuration. La validation cloud se poursuit avec le guide `cloud.md`.

## Vérification de la version 4 — 5 décembre 2026

Cette section actualise les limites de la livraison précédente décrite ci-dessus.

- `npm test` : 24 tests réussis. Les 16 tests existants de l'application restent valides, avec 8 tests supplémentaires de stockage relationnel et de migration SQLite.
- PostgreSQL 16.6 : 8 tests réussis sur les quatre services, dans des bases temporaires d'un vrai serveur Docker.
- MySQL 8.4 : 8 tests réussis sur les quatre services, avec TLS et certificat d'autorité vérifié, dans des bases temporaires d'un vrai serveur Docker.
- Les tests relationnels vérifient les colonnes réelles, les contraintes d'unicité/CHECK/clés étrangères, l'annulation des transactions, la reprise d'un ancien JSON, le redémarrage sans réimportation et l'accès concurrent au Stock par deux repositories.
- `npm run build` : compilation du Front réussie. Aucune modification du code Front pour cette correction.
- Les quatre images backend corrigées ont été construites localement avec leurs Dockerfiles.
- SQL Server 2022 Developer : 8 tests réussis sur les quatre services dans des bases temporaires d'un vrai serveur Docker. Le téléchargement initial de l'image a été lent, puis s'est terminé et a permis la validation. Le service managé Azure SQL reste à vérifier avec les identifiants de B.

Total : 48 tests réussis (24 tests locaux, puis 8 sur chacun des trois moteurs externes). Les conteneurs et bases temporaires des tests ont été supprimés après validation.

Pour reproduire les tests de moteurs SQL avec Docker Desktop démarré :

```bash
npm run test:sql -- postgres
npm run test:sql -- mysql
npm run test:sql -- mssql
```

Ces commandes téléchargent si nécessaire les images officielles, créent des conteneurs et bases temporaires isolés, puis les suppriment après les tests. Elles ne modifient pas les ressources cloud ou les conteneurs existants. Le test SQL Server utilise l'édition Developer réservée au développement et aux tests.

Les connexions vers RDS, Azure SQL, Oracle MySQL et le cloud Stock restent à vérifier avec les ressources managées et les identifiants du projet, de même qu'Entra ID et les secrets de production. Cette correction n'a modifié aucune ressource AWS.

## Intégration dans le dépôt local

La correction SQL a été intégrée dans C:/Users/xafok/coopcloud-maroc sur la branche feature/tiziri-argan. Les tests existants de ce dépôt ont été conservés : npm test y a exécuté 23 tests avec succès (15 existants et 8 relationnels). Le ZIP complet comporte en plus le test du proxy Front, d'où les 24 tests locaux indiqués ci-dessus. npm run build a réussi sans modification des fichiers du Front. L'image coopcloud-paiement:v4 a été construite depuis ce dépôt. Les fichiers remplacés ont été sauvegardés dans l'espace de travail Codex. Aucune base SQLite métier préexistante n'a été trouvée dans les chemins standards de ce dépôt ; les clés locales ont été conservées.
