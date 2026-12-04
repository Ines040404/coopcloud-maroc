# Préparation du déploiement cloud

Ce guide décrit la configuration à effectuer après la validation locale. Les comptes, domaines, clés, tenant et adresses de bases restent à renseigner avec B. Les conteneurs sont préparés pour fonctionner individuellement.

## Variables et secrets

Chaque service possède un `.env.example`. Pour lancer une API seule depuis son dossier, installez ses dépendances avec `npm ci`, créez son fichier `.env`, puis utilisez `npm start`. Sur le cloud, injectez directement les variables dans la plateforme. Le Dockerfile démarre `node server.js` et attend les variables de la plateforme.

`NODE_ENV=production`, `AUTH_MODE=entra` et le moteur cloud sont attendus pour le déploiement. `PORT=3000` est défini dans les Dockerfiles des API. Le Front Nginx écoute sur 8080. La santé de chaque composant est exposée sur `/health`.

Le Front reçoit uniquement des paramètres publics au moment de sa compilation. Les clés de service et mots de passe SQL sont injectés exclusivement dans les API. Les URLs `VITE_*` doivent utiliser les domaines HTTPS réellement créés. Pour Paiement, le Front peut utiliser `https://app.votre-domaine.ma`, puis appeler `/api/paiements/...`.

## Entra ID avec B

1. Créez l’inscription API v2 et le scope délégué `access_as_user`. Créez les rôles `client` et `gestionnaire`, puis attribuez-les aux comptes de test.
2. Créez l’inscription SPA du Front avec les redirections locales et le domaine final. Accordez la permission déléguée sur l’API.
3. Configurez `ENTRA_TENANT_ID` et `ENTRA_API_AUDIENCE` dans les quatre API. Pour les jetons v2, l’audience attendue est le GUID de l’inscription API.
4. Compilez le Front avec `VITE_AUTH_MODE=entra`, `VITE_ENTRA_TENANT_ID`, `VITE_ENTRA_CLIENT_ID` et `VITE_ENTRA_SCOPE=api://GUID_API/access_as_user`.
5. Testez un client, un gestionnaire, un jeton expiré et la lecture de la commande d’un autre client.

Le mode de démonstration locale est bloqué en production. L’inscription publique de nouveaux clients est une décision distincte. Le projet utilise les comptes de test du tenant.

## Images Docker

Exécutez les constructions depuis la racine, lorsque Docker Desktop fonctionne.

```bash
docker build -t tiziri-paiement ./paiement
docker build -t tiziri-stock ./stock
docker build -t tiziri-commandes ./commandes
docker build -t tiziri-produits ./produits
```

Pour le Front, ajoutez les paramètres publics obtenus avec B. Les valeurs ci-dessous doivent être remplacées avant publication.

```bash
docker build -t tiziri-front \
  --build-arg VITE_AUTH_MODE=entra \
  --build-arg VITE_PRODUITS_URL=https://produits.votre-domaine.ma \
  --build-arg VITE_STOCK_URL=https://stock.votre-domaine.ma \
  --build-arg VITE_COMMANDES_URL=https://commandes.votre-domaine.ma \
  --build-arg VITE_PAIEMENT_URL=https://app.votre-domaine.ma \
  --build-arg VITE_ENTRA_TENANT_ID=GUID_TENANT \
  --build-arg VITE_ENTRA_CLIENT_ID=GUID_FRONT \
  --build-arg VITE_ENTRA_SCOPE=api://GUID_API/access_as_user \
  ./front
```

Les fichiers de verrouillage individuels fixent les dépendances pour les images. La compilation locale globale utilise le verrouillage à la racine.

## AWS pour A

1. Préparez le compte avec MFA, accès IAM et alertes de budget. Créez ECR pour Front et Paiement.
2. Préparez un VPC, l’Internet Gateway et deux sous-réseaux publics dans deux zones de disponibilité. L’ALB public utilise ces deux sous-réseaux.
3. Placez les tâches ECS dans les sous-réseaux publics avec attribution d’IP publique et une route Internet. Elles pourront télécharger les images ECR, envoyer les journaux et récupérer les clés Entra ID. Cette variante utilise le choix du guide v2 sans NAT Gateway.
4. Créez RDS PostgreSQL dans un groupe de sous-réseaux privés couvrant deux zones. Désactivez l’accès public de la base. Autorisez le port 5432 depuis le groupe de sécurité Paiement uniquement.
5. Le groupe de sécurité ALB reçoit 443 et 80 depuis Internet. Les groupes des tâches autorisent leur port applicatif depuis le groupe ALB uniquement.
6. Déployez Paiement sur ECS Fargate avec `DB_DRIVER=postgres`, `DATABASE_URL`, les valeurs Entra ID, `COMMANDES_API_KEY` et `CORS_ORIGIN`. Activez TLS vers RDS avec `DB_SSL=true` et la chaîne de confiance de l’autorité de votre base. Un certificat privé doit être fourni à Node via `NODE_EXTRA_CA_CERTS`.
7. Demandez le certificat ACM du domaine `app` et validez-le dans Route 53. Configurez l’écouteur ALB 443 et la redirection de 80 vers HTTPS.
8. Créez un groupe cible Paiement de type IP sur le port 3000, santé `/health`. Ajoutez la règle `/api/paiements*`.
9. Déployez le Front avec son groupe cible IP sur le port 8080, santé `/health`, et la règle par défaut.
10. Créez l’alias Route 53 `app` vers l’ALB. Ajoutez les enregistrements de validation et les DNS demandés par B pour `produits`, `commandes` et `asuid.commandes`.

Un échec de récupération des secrets ou de connexion SQL empêche le service d’être sain. Consultez les journaux ECS. Les données locales de démonstration sont réinitialisées sur une nouvelle base cloud, où le catalogue initial est chargé une seule fois.

## Stock pour A

Choisissez le fournisseur avec l’enseignante avant le déploiement. Le service est un conteneur Node standard et utilise `DB_DRIVER=postgres` avec une base PostgreSQL accessible en TLS. Configurez `COMMANDES_API_KEY`, les valeurs Entra ID et `CORS_ORIGIN`, puis exposez `/health` et `/api/stock/...` par HTTPS.

Créez le DNS `stock` dans Route 53 selon les instructions du fournisseur. Si un hébergement gratuit se met en veille, son temps de réveil peut dépasser le délai interservices de cinq secondes. Réveillez et vérifiez le service avant la démonstration. La durée de disponibilité de la base gratuite doit couvrir la soutenance.

## Azure pour B

Construisez l’image de `commandes/`, poussez-la dans Azure Container Registry et déployez-la sur App Service Linux. Utilisez Azure SQL avec `DB_DRIVER=mssql`, `DB_HOST`, `DB_PORT=1433`, `DB_NAME`, `DB_USER`, `DB_PASSWORD` et `DB_SSL=true`.

Configurez `SERVICE_API_KEY`, `PRODUITS_URL`, `STOCK_URL`, `PAIEMENT_URL`, les paramètres Entra ID et `CORS_ORIGIN`. Le conteneur écoute sur 3000. Configurez le port applicatif App Service selon le modèle de conteneur choisi. Ajoutez le domaine `commandes`, demandez les enregistrements DNS à A et obtenez le certificat géré.

## Oracle pour B

Construisez l’image de `produits/`, poussez-la dans OCIR et déployez-la sur Container Instances. Utilisez MySQL avec `DB_DRIVER=mysql`, `DB_HOST`, `DB_PORT=3306`, `DB_NAME`, `DB_USER`, `DB_PASSWORD` et les paramètres TLS de votre instance.

Configurez Entra ID et CORS. Exposez le port 3000 privé derrière API Gateway et transmettez `/api/produits`, `/api/produits/{path*}`, `/api/cooperative` et `/health`. Autorisez les méthodes utilisées, dont OPTIONS. Configurez le certificat HTTPS du domaine `produits`, puis demandez le CNAME à A. Vérifiez le maintien des paramètres de requête et de l’en-tête Authorization.

## GitHub Actions

Le workflow `verification.yml` est fourni pour tester et construire les cinq composants sur chaque push ou Pull Request. Ajoutez ensuite les actions de publication ECR, ACR et OCIR et le déploiement vers les ressources que vous aurez créées. Le fournisseur de Stock et les identifiants exacts des ressources déterminent cette dernière étape.

## Validation finale

Vérifiez les quatre domaines HTTPS, la connexion Entra ID, l’achat accepté, le refus avec restitution du stock, l’alerte, le reçu et l’accès refusé pour un autre propriétaire. Relancez une demande après interruption du réseau pour démontrer l’idempotence. Les tests locaux ne remplacent pas ces vérifications avec les bases et certificats cloud.
