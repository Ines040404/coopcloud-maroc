# Tiziri Argan

CoopCloud Maroc adapté pour une seule coopérative marocaine de cosmétiques à l’argan. Cette version contient un Front React, quinze produits illustrés et quatre API indépendantes. Les prix, compositions, formats et textes sont des données de démonstration à valider par la coopérative.

## Démarrer sur votre ordinateur

Installez Node.js 22.14 ou une version LTS plus récente. Extrayez le ZIP dans un nouveau dossier, puis ouvrez Git Bash dans ce dossier.

```bash
npm ci
npm run dev
```

Ouvrez http://localhost:5173. Dans « Mon compte », choisissez le compte local `client`, `client2` ou `gestionnaire`. Ces sessions de démonstration utilisent des jetons signés et expirent après deux heures. Le lancement local lie les API à votre ordinateur. Les paiements sont simulés.

Les ports sont 5173 pour le Front, 3001 pour Paiement, 3002 pour Stock, 3003 pour Produits et 3004 pour Commandes. Arrêtez vos anciens serveurs sur ces ports avant le lancement. `Ctrl + C` arrête le lanceur et ses processus.

Le lancement autonome enregistre une base SQLite distincte par service dans `.data/`. Les données persistent après redémarrage. Ce mode permet de vérifier les échanges pendant la préparation des comptes cloud. Le mode production utilise PostgreSQL pour Paiement et Stock, MySQL pour Produits, et SQL Server pour Commandes. La configuration se trouve dans les `.env.example` de chaque service.

## Essayer le parcours complet

1. Consultez les quinze produits dans « Nos soins », filtrez par catégorie et ouvrez une fiche.
2. Connectez-vous avec `client`. Ajoutez deux huiles d’argan au panier.
3. Dans le panier, cliquez sur « Préremplir les données fictives », choisissez « Paiement accepté », puis cliquez sur « Payer en simulation ». Le service Commandes récupère les prix de Produits, réserve Stock et appelle Paiement.
4. Consultez « Mes commandes », puis « Paiements et reçus ». Ouvrez et téléchargez le reçu JSON.
5. Déconnectez-vous, puis choisissez `gestionnaire`. Vérifiez le stock, les alertes de seuil et les commandes reçues. Vous pouvez faire avancer une commande de payée à en préparation, expédiée puis livrée.
6. Avec un compte client, passez une nouvelle commande en choisissant « Paiement refusé ». Utilisez les données fictives de ce scénario. La commande passe à l’échec et le stock réservé est libéré.
7. Le compte `client2` possède son propre panier, ses paiements et ses commandes. Reconnectez-vous au premier compte pour retrouver son panier. Le gestionnaire gère les produits et les commandes depuis son espace.

La connexion précède l’ajout au panier. Le panier est conservé par identifiant du client et du tenant dans le navigateur. La clé commune de l’ancienne version reste inutilisée car son contenu ne permet pas d’identifier le propriétaire. Le formulaire de paiement demande un nom fictif, une carte fictive, une date de test future et le code 123. Seul le scénario choisi est envoyé à Commandes puis Paiement. Les champs du formulaire restent dans la page et ne sont pas enregistrés dans les bases.

## Organisation

| Dossier | Responsable | Déploiement prévu |
| --- | --- | --- |
| `front/` | A et B, intégration A | AWS ECS, Nginx sur le port 8080 |
| `paiement/` | A | AWS ECS et RDS PostgreSQL |
| `stock/` | A | Fournisseur à choisir et PostgreSQL |
| `commandes/` | B | Azure App Service et Azure SQL |
| `produits/` | B | Oracle Container Instances et MySQL |
| `docs/` | A et B | Contrat d’API, changements, préparation cloud |

Le Front appelle les quatre API par leur URL. Les appels entre API utilisent `X-API-Key`. Les secrets de service restent dans les API. En production, le Front se connecte avec MSAL et chaque API vérifie les jetons Entra ID.

## Vérifications

```bash
npm test
npm run build
```

Les tests lancent les quatre API sur les ports 13601 à 13604 et créent des données temporaires distinctes. Ils couvrent le paiement, le rejeu concurrent, le refus, la propriété des données, les rôles, le reçu, la persistance, le stock concurrent et la reprise d’une commande après une panne de Stock.

Les commandes `npm ci`, `npm run dev`, `npm test` et `npm run build` se lancent à la racine. Chaque dossier possède également son propre `package.json` et son Dockerfile pour être déployé individuellement.

## Avant de publier

Consultez `docs/cloud.md` et `docs/modifications.md`. Les identifiants Entra ID, domaines, adresses des bases et clés sont à renseigner avec B. Les `.env` et les données locales sont exclus de Git. Le lanceur local génère ses secrets dans `.data/`.

La base de chaque service contient un agrégat JSON dans une ligne SQL, modifié dans une transaction avec verrou. Ce choix simplifie ce prototype à petit catalogue et préserve l’atomicité des réservations et paiements. Une charge élevée nécessiterait des tables métier normalisées et des verrous plus fins. Voir `docs/donnees.md` pour les détails.

## Source et licence

Cette adaptation part du ZIP de [Medo-ID/ecommerce-app](https://github.com/Medo-ID/ecommerce-app), sous licence MIT. L’utilitaire de panier local a été adapté. La navigation catalogue, les fiches, le panier et les commandes ont servi de référence fonctionnelle. Les API ont été réécrites pour séparer les quatre services, les bases et les identités. Le fichier `LICENSE` conserve le copyright original. Le détail figure dans `docs/modifications.md`.

Les quinze visuels produits sont des illustrations générées pour ce projet. Le catalogue ne revendique aucune certification.
