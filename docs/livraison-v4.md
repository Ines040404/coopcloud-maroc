# ZIP corrigé — Tiziri Argan v4

Les quatre services utilisent maintenant des tables métier relationnelles, avec une base indépendante par service. Les contrats API, le Front et ses 15 visuels sont conservés.

| Service | Moteur cloud prévu | Tables |
| --- | --- | --- |
| Paiement (A) | PostgreSQL / RDS | `paiements` |
| Stock (A) | PostgreSQL / cloud à choisir | `stocks`, `reservations`, `reservation_lignes`, `alertes` |
| Commandes (B) | Azure SQL | `commandes`, `commande_lignes` |
| Produits (B) | MySQL / Oracle Cloud | `produits`, `cooperative` |

## Installation dans un nouveau dossier

Extraire le ZIP, ouvrir Git Bash dans le dossier `coopcloud-maroc` contenant le `package.json` racine :

```bash
npm ci
npm test
npm run build
npm run dev
```

La dernière commande reste active. Ouvrir l'adresse affichée, généralement `http://127.0.0.1:5173`. Ne pas coller les messages de résultat dans le terminal. Arrêter avec Ctrl+C.

## Mise à jour d'un dépôt existant

Conserver `.git` et les secrets `.env`. Copier les nouveaux fichiers de chaque service : `repository.js`, `schema.js`, `relational-schema.js`, `sql-engine.js`, `schema.sql`, ainsi que `tests/` et les documents mis à jour. Ne pas copier `node_modules` ou `dist`. Faire un commit sur une branche de travail et valider les tests avant fusion.

## Migration des données existantes

Arrêter toutes les anciennes instances du service et sauvegarder sa base avant remplacement du code. Ne jamais faire tourner v3 et v4 simultanément contre une même base. Conserver les fichiers SQLite et les bases cloud.

Au premier démarrage, le nouveau code importe l'ancien `service_state` une seule fois, dans une transaction. Les erreurs annulent la migration ; ne pas effacer les données pour contourner un échec. La table historique reste intacte, mais n'est plus lue ni écrite après migration. Voir `donnees.md` pour les détails.

## Déploiement cloud

Reconstruire les images backend avec cette version avant déploiement. Le Front déjà dans ECR/ECS n'a pas besoin d'être remplacé pour cette correction de base. Ses adresses d'API et Entra ID restent à finaliser séparément. Cette livraison ne modifie aucune ressource AWS.

Avant la soutenance, vérifier les vrais services managés, TLS, les secrets, DNS, CORS et Entra ID. Les tests locaux sur moteurs SQL ne remplacent pas cette intégration cloud.
