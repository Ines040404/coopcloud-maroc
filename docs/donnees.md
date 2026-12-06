# Données relationnelles et migration — version 4

Chaque service possède sa propre base et ses identifiants. Il ne consulte jamais la base d'un autre service. Les références externes (`produit_id`, `client_oid`, `paiement_id`) restent des identifiants échangés par API ; aucune clé étrangère ne traverse les clouds.

| Service | Local | Cloud prévu | Tables métier |
| --- | --- | --- | --- |
| Paiement | SQLite | PostgreSQL / AWS RDS | `paiements` |
| Stock | SQLite | PostgreSQL / fournisseur à choisir | `stocks`, `reservations`, `reservation_lignes`, `alertes` |
| Commandes | SQLite | SQL Server / Azure SQL | `commandes`, `commande_lignes` |
| Produits | SQLite | MySQL / Oracle Cloud | `produits`, `cooperative` |

## Tables et colonnes

- `paiements` : `id` (clé primaire), `commande_id` (unique), `client_oid`, `montant` (DECIMAL), `devise`, `mode`, `statut`, `cree_le`. Chaque résultat accepté ou refusé occupe une ligne. Le calcul applicatif reste en centimes entiers ; `montantCentimes` est reconstruit depuis le montant SQL, sans duplication.
- `stocks` : `produit_id` (clé primaire), `nom`, `quantite`, `seuil`.
- `reservations` : `commande_id` (clé primaire), `statut`.
- `reservation_lignes` : `commande_id`, `produit_id`, `quantite`, clé primaire composée et clés étrangères locales vers `reservations` et `stocks`.
- `alertes` : `id`, `produit_id` (clé étrangère locale), `nom`, `quantite_restante`, `seuil`, `date_alerte`, `lue`. Les alertes appartiennent uniquement à Stock.
- `commandes` : `id`, `client_oid`, `montant`, `statut`, `cree_le`, `mode`, `paiement_id`.
- `commande_lignes` : `commande_id`, `produit_id`, `nom`, `quantite`, `prix`, clé primaire composée et clé étrangère vers `commandes`. Le prix historique est conservé. `demande` de l'API est reconstruite depuis les lignes, sans document JSON.
- `produits` : `id`, `slug` facultatif, `nom`, `description`, `ingredients`, `categorie`, `format`, `prix`, `image_url`, `actif`. Un produit désactivé reste conservé.
- `cooperative` : une ligne de présentation (`id=1`, `nom`, `presentation`, `histoire`, `contact`). C'est une vraie table avec ses colonnes, et non un document JSON.

Chaque base contient aussi `repository_meta(id, version)`, une table technique de suivi de migration. Les fichiers `schema.sql` dans chaque service exposent le DDL du moteur cloud prévu. Le démarrage crée les tables manquantes : le compte d'installation doit avoir ces autorisations. Aucun secret de connexion n'est inclus dans le schéma.

## Migration depuis les anciennes versions

1. Arrêter toutes les anciennes instances du service et sauvegarder sa base avant remplacement du code. Ne pas faire tourner v3 et v4 simultanément contre la même base.
2. Remplacer le code, sans effacer le fichier SQLite ou la base cloud.
3. Au premier démarrage, les tables métier sont créées. Si `service_state` contient sa ligne 1, son ancien JSON est importé dans les tables dans une transaction. Sinon, une base neuve reçoit les données initiales.
4. Après succès, `repository_meta.version` passe à 1. Les démarrages suivants utilisent uniquement les tables métier, sans réimportation ni réinitialisation.
5. La table `service_state` est conservée intacte comme archive et ne reçoit plus d'écriture. Elle n'existe pas dans une base neuve. Ne pas l'utiliser pour consulter les données actuelles.

Si la migration échoue (données invalides, doublons, références absentes), les écritures sont annulées et le service refuse de démarrer. Corriger la source après sauvegarde ; ne pas effacer les données pour contourner l'erreur. Des tables métier remplies sans métadonnée de version demandent une reprise manuelle pour éviter un écrasement silencieux.

## Transactions et limites

Les accès sont dans `repository.js`, `schema.js`, `relational-schema.js` et `sql-engine.js`, présents dans chaque dossier pour construire des images Docker indépendantes. Les routes et réponses API restent identiques. `read()` reconstruit les objets attendus et `transaction(fn)` écrit uniquement les lignes ajoutées, supprimées ou modifiées. Les clés primaires, contraintes d'unicité, CHECK et clés étrangères protègent les données SQL.

Les opérations d'un service sont encore sérialisées pour préserver les mutations couvrant plusieurs lignes : SQLite `BEGIN IMMEDIATE`, PostgreSQL verrou consultatif transactionnel, MySQL verrou `FOR UPDATE` sur la ligne de métadonnées, SQL Server `sp_getapplock` transactionnel. Une réservation et toutes ses lignes sont atomiques, y compris si deux instances cloud accèdent à la même base. Aucun appel réseau n'est effectué sous ce verrou.

Limite assumée : le repository charge encore les lignes du service pour reconstruire les objets et utilise un verrou global par service. Le stockage est bien relationnel ; une forte charge demandera des requêtes ciblées et des verrous plus fins. Le catalogue de démonstration compte 15 produits.

En production, activer TLS (`DB_SSL=true`) et les sauvegardes du fournisseur. PostgreSQL et MySQL acceptent `DB_SSL_CA` (chemin du certificat d'autorité PEM fourni par l'hébergeur) si nécessaire pour vérifier leur certificat. Monter ce fichier dans le conteneur et configurer son chemin. Garder `DB_TRUST_CERT` absent/false ; cette option sert uniquement aux tests SQL Server locaux à certificat autosigné. `.data/`, `.env`, mots de passe et données utilisateur sont exclus de Git et du ZIP.
