-- paiement : postgres. À exécuter dans la base indépendante du service.
-- Référence DDL ; le repository initialise aussi ces tables au démarrage.
-- Laisser le repository importer et initialiser les données.

CREATE TABLE IF NOT EXISTS repository_meta (id INTEGER PRIMARY KEY, version INTEGER NOT NULL CHECK(version >= 0));

CREATE TABLE IF NOT EXISTS paiements (
id VARCHAR(36) PRIMARY KEY, commande_id VARCHAR(36) NOT NULL UNIQUE, client_oid VARCHAR(36) NOT NULL,
montant DECIMAL(16,2) NOT NULL CHECK(montant > 0), devise VARCHAR(3) NOT NULL CHECK(devise='MAD'),
mode VARCHAR(30) NOT NULL CHECK(mode IN ('carte_test','carte_refusee_test')),
statut VARCHAR(16) NOT NULL CHECK(statut IN ('accepte','refuse')), cree_le VARCHAR(30) NOT NULL
);
