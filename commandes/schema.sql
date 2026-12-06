-- commandes : mssql. À exécuter dans la base indépendante du service.
-- Référence DDL ; le repository initialise aussi ces tables au démarrage.
-- Laisser le repository importer et initialiser les données.

IF OBJECT_ID(N'dbo.repository_meta',N'U') IS NULL CREATE TABLE repository_meta (id INTEGER PRIMARY KEY, version INTEGER NOT NULL CHECK(version >= 0));

IF OBJECT_ID(N'dbo.commandes',N'U') IS NULL CREATE TABLE commandes (id NVARCHAR(36) PRIMARY KEY, client_oid NVARCHAR(36) NOT NULL,
montant DECIMAL(16,2) NOT NULL CHECK(montant > 0), statut NVARCHAR(40) NOT NULL
CHECK(statut IN ('reservation_en_cours','en_attente_paiement','paiement_en_cours','payee','echec_paiement','en_preparation','expediee','livree')),
cree_le NVARCHAR(30) NOT NULL, mode NVARCHAR(30) NULL CHECK(mode IN ('carte_test','carte_refusee_test')), paiement_id NVARCHAR(36) NULL);

IF OBJECT_ID(N'dbo.commande_lignes',N'U') IS NULL CREATE TABLE commande_lignes (commande_id NVARCHAR(36) NOT NULL, produit_id NVARCHAR(36) NOT NULL,
nom NVARCHAR(2000) NOT NULL, quantite INTEGER NOT NULL CHECK(quantite > 0), prix DECIMAL(16,2) NOT NULL CHECK(prix > 0),
PRIMARY KEY(commande_id,produit_id), FOREIGN KEY(commande_id) REFERENCES commandes(id));
