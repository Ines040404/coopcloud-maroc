# Vérifications de la livraison

Le 4 décembre 2026, le Front corrigé a été compilé avec Vite. La suite comporte quinze tests portant sur les API, les paniers par compte, les identités et le formulaire de paiement fictif. L’audit npm de la première livraison après mise à jour de React Router a renvoyé zéro vulnérabilité connue. Les dépendances restent identiques dans ce correctif. La présence des quinze images référencées par le catalogue a été contrôlée.

Les tests lancent quatre vrais serveurs HTTP et utilisent des bases SQLite temporaires. Ils vérifient le catalogue de quinze produits, la clé d’API, les entrées invalides, l’idempotence concurrente, le conflit de corps, la propriété des paiements et reçus, les rôles, la persistance après redémarrage, le refus 402 rejouable, l’achat complet, le seuil de stock, les réservations concurrentes, la libération unique, la reprise après panne de Stock et les droits de modification du catalogue.

L’accueil et le catalogue de la première livraison ont été inspectés dans Chrome sur le poste local, avec chargement des données depuis les API. Sur le Front corrigé, le catalogue visiteur affiche les liens de connexion avant achat. La vérification visuelle complète du formulaire corrigé a été limitée par les erreurs de capture de fenêtre du navigateur. Les tests couvrent la séparation des clés de panier, l’identité du compte, les champs fictifs et les échanges API. La vérification visuelle ne constitue pas un test complet de chaque formulaire et format d’écran.

Les bases PostgreSQL, MySQL et Azure SQL ainsi que la connexion Microsoft Entra ID restent à tester avec les ressources et identifiants des deux membres du projet. Les Dockerfiles sont fournis, et le workflow GitHub Actions prévoit leurs constructions. Le moteur Docker local étant arrêté pendant la préparation, leurs builds n’ont pas été exécutés sur ce poste.

Cette livraison contient du code source et les instructions nécessaires à sa configuration. La validation cloud se poursuit avec le guide `cloud.md`.
