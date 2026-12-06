-- produits : mysql. À exécuter dans la base indépendante du service.
-- Référence DDL ; le repository initialise aussi ces tables au démarrage.
-- Laisser le repository importer et initialiser les données.

CREATE TABLE IF NOT EXISTS repository_meta (id INTEGER PRIMARY KEY, version INTEGER NOT NULL CHECK(version >= 0)) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS produits (id VARCHAR(36) PRIMARY KEY, slug VARCHAR(255) NULL, nom VARCHAR(2000) NOT NULL,
description VARCHAR(2000) NOT NULL, ingredients VARCHAR(2000) NOT NULL, categorie VARCHAR(2000) NOT NULL,
format VARCHAR(2000) NOT NULL, prix DECIMAL(16,2) NOT NULL CHECK(prix > 0), image_url VARCHAR(4000) NOT NULL,
actif INTEGER NOT NULL CHECK(actif IN (0,1))) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS cooperative (id INTEGER PRIMARY KEY CHECK(id=1), nom VARCHAR(2000) NOT NULL,
presentation VARCHAR(3000) NOT NULL, histoire VARCHAR(3000) NOT NULL, contact VARCHAR(3000) NOT NULL) ENGINE=InnoDB;
