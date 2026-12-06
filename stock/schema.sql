-- stock : postgres. À exécuter dans la base indépendante du service.
-- Référence DDL ; le repository initialise aussi ces tables au démarrage.
-- Laisser le repository importer et initialiser les données.

CREATE TABLE IF NOT EXISTS repository_meta (id INTEGER PRIMARY KEY, version INTEGER NOT NULL CHECK(version >= 0));

CREATE TABLE IF NOT EXISTS stocks (produit_id VARCHAR(36) PRIMARY KEY, nom VARCHAR(2000) NOT NULL,
quantite INTEGER NOT NULL CHECK(quantite >= 0), seuil INTEGER NOT NULL CHECK(seuil >= 0));

CREATE TABLE IF NOT EXISTS reservations (commande_id VARCHAR(36) PRIMARY KEY,
statut VARCHAR(16) NOT NULL CHECK(statut IN ('reservee','confirmee','liberee')));

CREATE TABLE IF NOT EXISTS reservation_lignes (commande_id VARCHAR(36) NOT NULL, produit_id VARCHAR(36) NOT NULL,
quantite INTEGER NOT NULL CHECK(quantite > 0), PRIMARY KEY(commande_id,produit_id),
FOREIGN KEY(commande_id) REFERENCES reservations(commande_id), FOREIGN KEY(produit_id) REFERENCES stocks(produit_id));

CREATE TABLE IF NOT EXISTS alertes (id VARCHAR(36) PRIMARY KEY, produit_id VARCHAR(36) NOT NULL, nom VARCHAR(2000) NOT NULL,
quantite_restante INTEGER NOT NULL CHECK(quantite_restante >= 0), seuil INTEGER NOT NULL CHECK(seuil >= 0),
date_alerte VARCHAR(30) NOT NULL, lue INTEGER NOT NULL CHECK(lue IN (0,1)), FOREIGN KEY(produit_id) REFERENCES stocks(produit_id));
