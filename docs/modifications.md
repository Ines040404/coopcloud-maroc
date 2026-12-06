# Modifications apportées à la boutique source

Cette adaptation prépare une démonstration cloud pour Tiziri Argan, une seule coopérative avec quinze soins. Elle est livrée dans un dossier distinct pour permettre sa vérification avant intégration au dépôt GitHub existant.

## Correctifs du panier et du formulaire de paiement

La nouvelle livraison sépare les paniers par identifiant du client et du tenant. Le changement de compte recrée l’état du Front avec le panier de ce compte. L’ancien panier commun reste inutilisé, son propriétaire étant inconnu. La connexion est demandée avant l’ajout d’un produit et le gestionnaire dispose de ses pages de gestion. Le deuxième client reste disponible pour démontrer cette séparation.

Le paiement comporte un formulaire de démonstration avec nom du titulaire, numéro fictif, date de test et code de sécurité fictif. Un bouton préremplit les valeurs proposées. L’utilisateur choisit ensuite le résultat accepté ou refusé. Les données du formulaire sont validées dans la page. Seul `mode` est transmis à Commandes. La reprise d’une commande utilise également ce formulaire. Le scénario déjà associé à la commande est conservé pour assurer le rejeu. L’API refuse les champs de carte ajoutés à la demande de paiement.

La page Stock explique le total disponible à enregistrer et donne un exemple avec sept unités et dix unités reçues.

## Identité et catalogue

La boutique de chaises devient une boutique de cosmétiques avec une palette crème, olive et dorée. La marque provisoire Tiziri Argan est présente dans la navigation, les fiches, l’accueil et les reçus. Les pages sont en français, les montants en MAD. Les quinze visuels produits suivent le style de l’huile d’argan validée.

Les produits sont huile d’argan, huile d’amande douce, huile de massage, sérum visage, crème visage, crème mains, lait corps, baume à lèvres, savon à l’argan, savon noir, gommage corps, masque à l’argile, shampoing, masque cheveux et coffret découverte.

Les prix, ingrédients, formats, histoire de la coopérative et informations de contact restent à valider. Les compositions sont proposées pour la démonstration. Les images sont des illustrations générées. Le nom provisoire et la palette reprennent les choix validés dans la conversation.

## Front

React est conservé. Vite remplace React Scripts. La structure du panier local reprend l’utilitaire `client/src/utils/cartStorage.js` du projet source avec une nouvelle clé de stockage et une gestion des données invalides. Les pages et la présentation sont réécrites pour le parcours demandé.

Les pages disponibles sont Accueil, Nos soins, Fiche produit, Panier, Connexion, Mes commandes, Mes paiements et reçus, Gestion des produits, Mon stock, Alertes de stock, Commandes reçues et Présentation de la coopérative. Le gestionnaire peut ajouter, modifier et désactiver un produit, créer sa ligne de stock, modifier les disponibilités et seuils, lire une alerte et faire avancer les commandes payées.

Le reçu est affiché et téléchargeable en JSON. Les appels de paiement passent par Commandes. Les prix du panier sont indicatifs et sont recalculés dans Commandes depuis le catalogue.

## Services

Le serveur unique du ZIP est remplacé par quatre applications Express, chacune avec son `package.json`, son `repository.js`, son Dockerfile et sa configuration. Les UUID remplacent les identifiants entiers du modèle initial. Les services communiquent par HTTP et utilisent HTTPS une fois déployés.

Paiement simule l’acceptation ou le refus. Il conserve le propriétaire, le montant, le mode et le résultat. Il traite les demandes répétées avec `Idempotency-Key = commandeId`. Un corps différent donne 409. Le refus donne 402 à chaque rejeu. Le reçu concerne uniquement un paiement accepté. Les commissions et reversements disparaissent.

Stock conserve ses alertes dans sa propre base. Une réservation diminue immédiatement la disponibilité. La confirmation marque la réservation comme définitive. La libération restitue les unités une seule fois. Les mutations sont transactionnelles, y compris lorsque plusieurs commandes réservent simultanément. Les demandes de confirmation et libération sont rejouables.

Commandes calcule ses montants à partir des prix officiels de Produits, réserve Stock, appelle Paiement puis confirme ou libère la réservation. Une erreur réseau conserve la commande afin de reprendre le même parcours avec les mêmes identifiants. Une commande refusée est terminale. Le client crée une nouvelle commande pour essayer un autre mode.

Produits gère le catalogue et la présentation de la seule coopérative. Il possède sa propre base et n’enregistre aucun reversement ou alerte de stock.

## Connexion et accès

La connexion locale et GitHub de la boutique source est remplacée par MSAL pour le mode cloud. Les API vérifient signature, émetteur, audience, expiration, tenant, scope et rôle des jetons. Les rôles sont `client` et `gestionnaire`. Les lectures de paiements et commandes vérifient le propriétaire. Commandes prend l’identité depuis le jeton, puis transmet le `clientOid` à Paiement avec une clé de service.

Un mode local distinct permet de tester sans tenant configuré. Il délivre des jetons signés avec un secret aléatoire créé sur l’ordinateur. Il est bloqué avec `NODE_ENV=production`. Aucun secret d’API n’est livré au navigateur.

## Données et déploiement

Le lancement local utilise quatre bases SQLite persistantes pour permettre un essai immédiat. Les adaptateurs de production permettent PostgreSQL, MySQL et SQL Server selon le service. Le stockage relationnel et la migration sont décrits dans `donnees.md`.

Chaque composant possède un Dockerfile. Le Front est servi par Nginx avec reprise des routes React. Les API écoutent le port 3000 en conteneur. Le pipeline GitHub Actions installe les dépendances, exécute les tests, compile le Front et vérifie les cinq constructions Docker. La publication vers vos registres et clouds se configure après choix des comptes et destinations.

## Vérifications et limites

Les tests automatisés couvrent les échanges réels entre les quatre API avec stockage SQLite local. Le build de production du Front est également vérifié. Le compte-rendu final de livraison précise le nombre de tests passés et les vérifications visuelles réalisées.

Les moteurs SQL et images Docker ont fait l'objet de contrôles locaux pour la version 4 (voir `verification.md`). Les connexions aux bases managées des fournisseurs et à Entra ID nécessitent encore une vérification d'intégration avec vos ressources et secrets. Le cloud de Stock reste à choisir.

Les réservations sans paiement restent présentes et disponibles dans le suivi du client. La reprise est prévue après une panne. Un futur besoin d’annulation volontaire ou d’expiration automatique demanderait un accord métier et des routes complémentaires. Les opérations de stock du gestionnaire modifient la disponibilité actuelle et doivent tenir compte des réservations en cours.


## Version 4 : tables relationnelles

Paiement, Stock, Commandes et Produits utilisent des tables métier, des contraintes SQL et une migration transactionnelle depuis service_state. Les contrats API et le Front sont conservés. Voir donnees.md et livraison-v4.md.
