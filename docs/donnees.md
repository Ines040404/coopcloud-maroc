# Données et transactions

Chaque API possède son propre stockage et ignore les bases des autres. Tous les accès passent par `repository.js`. Le code métier demande `read()` pour un instantané et `transaction(fn)` pour une mutation synchrone.

## Moteurs

| Service | Démonstration locale | Déploiement prévu |
| --- | --- | --- |
| Paiement | SQLite | PostgreSQL |
| Stock | SQLite | PostgreSQL |
| Commandes | SQLite | SQL Server et Azure SQL |
| Produits | SQLite | MySQL |

Le repository crée une table `service_state` contenant `id` et `payload`. L’unique ligne du service a l’identifiant 1. Le payload est un document JSON sérialisé. Le schéma initial est créé une seule fois. Les redémarrages gardent les données déjà enregistrées. La modification de `catalogue.json` affecte uniquement une base nouvelle.

SQLite utilise `BEGIN IMMEDIATE`, PostgreSQL et MySQL utilisent une transaction avec `SELECT ... FOR UPDATE`, SQL Server utilise une transaction sérialisable et les verrous `UPDLOCK,HOLDLOCK`. Les mutations d’un même service sont donc sérialisées. Cela assure qu’une réservation concurrente respecte la disponibilité et qu’un paiement rejoué conserve son résultat. Le verrouillage porte sur tout l’agrégat. Ce modèle convient au prototype pédagogique. Les recherches et mutations d’une grande boutique demanderaient une évolution du schéma.

## Paiements

Le document contient `paiements`. Chaque paiement possède `id`, `commandeId`, `clientOid`, `montant`, `montantCentimes`, `devise`, `mode`, `statut` et `creeLe`. Les calculs sont effectués en centimes entiers. Les montants supérieurs à deux décimales sont rejetés avant enregistrement. L’unicité par `commandeId` est contrôlée sous verrou transactionnel. Le résultat, y compris un refus, survit au redémarrage.

## Stock

Le document contient `stocks`, `reservations` et `alertes`. Un stock est identifié par le `produitId` de Produits. La quantité représente les unités encore disponibles à la vente. Une réservation soustrait les quantités dans une transaction couvrant toutes les lignes. Elle crée ou actualise une alerte non lue lorsque la disponibilité atteint le seuil. La confirmation conserve les quantités déjà soustraites. La libération les restitue et actualise l’alerte.

## Commandes

Le document contient `commandes`. Le client génère l’UUID de création et le passe dans `Idempotency-Key`. Le prix est lu depuis Produits et conservé dans chaque ligne de commande pour préserver l’historique. Les états `reservation_en_cours` et `paiement_en_cours` permettent de reprendre les échanges après une erreur réseau. Les routes distantes sont rejouables. Les appels réseau restent hors des transactions de base.

## Produits

Le document contient `produits` et `cooperative`. Chaque produit est désactivé sans suppression pour conserver les références historiques. Une nouvelle référence doit recevoir une ligne de stock depuis l’espace gestionnaire.

## Sauvegarde

En production, activez les sauvegardes et la politique de rétention du fournisseur de la base. Conservez `.data/` uniquement sur votre ordinateur pendant la démonstration locale. Les fichiers SQLite et secrets locaux sont exclus du ZIP livré et de Git. Le fichier `compose.yaml` utilise des volumes nommés pour les deux bases PostgreSQL locales.
