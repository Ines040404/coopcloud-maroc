# Contrat des API Tiziri Argan

Contrat proposé à valider avec B avant l’intégration. JSON UTF-8, UUID pour les identifiants, dates UTC ISO 8601, montants MAD. Les erreurs renvoient `erreur` et `message`. Le refus peut aussi inclure le paiement ou la commande concernée. Les routes publiques restent accessibles sans connexion.

## Accès

Les routes utilisateur reçoivent `Authorization: Bearer JETON`. Les API vérifient un jeton d’accès Entra ID v2 portant `oid`, `tid`, `roles`, `aud`, `iss`, `exp` et le scope `access_as_user`. L’audience est le GUID de l’inscription API. Les rôles sont `client` et `gestionnaire`. Le client ne lit que ses données, avec réponse 403 s’il demande celles d’un autre client.

Les routes internes de Stock et la création de Paiement reçoivent `X-API-Key`. La clé est configurée dans `COMMANDES_API_KEY` du service appelé et `SERVICE_API_KEY` de Commandes. Pour le prototype, une même clé peut être partagée entre ces trois services. Elle se transmet en privé et reste absente du Front.

Chaque service expose `GET /health`, avec réponse 200 `{ "service": "paiement", "etat": "ok", "version": "2.0.0" }` lorsque sa base répond.

## Produits

| Méthode et chemin | Accès | Résultat |
| --- | --- | --- |
| `GET /api/produits` | Public | Tableau des produits actifs, filtre facultatif `categorie` |
| `GET /api/produits?tous=true` | Gestionnaire | Produits actifs et désactivés |
| `GET /api/produits/{id}` | Public | Produit actif, sinon 404 |
| `POST /api/produits` | Gestionnaire | Création, réponse 201 avec le produit |
| `PUT /api/produits/{id}` | Gestionnaire | Modification des champs du produit |
| `PATCH /api/produits/{id}/desactiver` | Gestionnaire | Désactivation, réponse 204 |
| `GET /api/cooperative` | Public | Présentation de la seule coopérative |
| `PUT /api/cooperative` | Gestionnaire | Remplacement de `presentation`, `histoire`, `contact` |

Exemple de création ou modification de produit.

```json
{"nom":"Huile d’argan","description":"Soin cosmétique à l’argan","ingredients":"Argania spinosa kernel oil","categorie":"Huiles","format":"50 ml","prix":120,"imageUrl":"/images/produits/huile-argan.png"}
```

Tous ces champs sont requis. Le prix est positif avec deux décimales au maximum. Les textes ont une limite de 2000 caractères. L’image utilise un chemin du catalogue ou une URL HTTPS. Les données invalides donnent 400, l’absence de jeton 401, le mauvais rôle 403 et un produit introuvable 404. Le catalogue livré contient exactement quinze produits de démonstration. Le gestionnaire peut en ajouter pour essayer le CRUD.

## Stock

| Méthode et chemin | Accès | Résultat |
| --- | --- | --- |
| `GET /api/stock/{produitId}` | Public | Disponibilité et seuil, sinon 404 |
| `GET /api/stock` | Gestionnaire | Toutes les lignes de stock |
| `PUT /api/stock/{produitId}` | Gestionnaire | Enregistre `quantite` et `seuil`, crée une ligne avec `nom` |
| `POST /api/stock/reserver` | Clé de service | Réserve toutes les lignes atomiquement |
| `POST /api/stock/confirmer` | Clé de service | Marque la réservation définitive |
| `POST /api/stock/liberer` | Clé de service | Restitue une réservation une seule fois |
| `GET /api/stock/alertes` | Gestionnaire | Alertes stock avec état de lecture |
| `PATCH /api/stock/alertes/{id}` | Gestionnaire | Marque l’alerte comme lue |

Exemple de réservation.

```json
{"commandeId":"30000000-0000-4000-8000-000000000001","lignes":[{"produitId":"10000000-0000-4000-8000-000000000001","quantite":2}]}
```

La confirmation et la libération prennent uniquement `commandeId`. La réservation diminue immédiatement la disponibilité. La confirmation conserve cette quantité. La libération restitue les unités. Cette route de confirmation complète la liste abrégée du guide v2 et doit être validée avec B.

Chaque produit apparaît une seule fois, avec une quantité entière de 1 à 1000. Une réservation contient de 1 à 50 lignes. Le rejeu compare les lignes normalisées. Stock insuffisant, contenu différent, réservation déjà libérée ou transition impossible donnent 409. La ligne absente donne 404 et les entrées invalides 400. Les alertes restent dans Stock.

## Paiement

| Méthode et chemin | Accès | Résultat |
| --- | --- | --- |
| `POST /api/paiements` | Clé de service | Paiement simulé accepté ou refusé |
| `GET /api/paiements/mes` | Client | Ses paiements |
| `GET /api/paiements/{id}` | Client propriétaire | Détail |
| `GET /api/paiements/{id}/recu` | Client propriétaire | Reçu JSON d’un paiement accepté |

Commandes transmet le `clientOid` obtenu depuis son jeton vérifié. Le Front fournit uniquement le mode à Commandes. Il ne crée aucun paiement directement.

```json
{"commandeId":"30000000-0000-4000-8000-000000000001","clientOid":"20000000-0000-4000-8000-000000000001","montant":240,"mode":"carte_test"}
```

L’en-tête `Idempotency-Key` doit être exactement égal à `commandeId`. Champs autorisés `commandeId`, `clientOid`, `montant`, `mode`. Modes `carte_test` et `carte_refusee_test`. Le montant est un nombre strictement positif, au maximum 9 999 999 999,99 MAD et deux décimales.

Première acceptation 201 avec le paiement. Rejeu identique 200 avec le même paiement. Changement de corps avec la même commande 409. Refus 402 avec `PAIEMENT_REFUSE`, y compris au rejeu. Entrées invalides 400, clé absente ou erronée 401, lecture d’un autre propriétaire 403, identifiant inconnu 404, reçu d’un paiement refusé 409.

Une commande possède un seul résultat de paiement. Après un refus, le client crée une nouvelle commande pour essayer un autre mode. Cette règle doit être confirmée avec B.

## Commandes

| Méthode et chemin | Accès | Résultat |
| --- | --- | --- |
| `POST /api/commandes` | Client | Crée ou reprend une commande et sa réservation |
| `GET /api/commandes/mes` | Client | Ses commandes |
| `GET /api/commandes/recues` | Gestionnaire | Commandes de la coopérative |
| `GET /api/commandes/{id}` | Client propriétaire | Détail |
| `POST /api/commandes/{id}/payer` | Client propriétaire | Orchestration Paiement et Stock |
| `PATCH /api/commandes/{id}/statut` | Gestionnaire | Avancement de la préparation |

La création prend `lignes`, comme Stock. L’en-tête `Idempotency-Key` contient un UUID généré par le Front et réutilisé après une erreur. Les quantités suivent les limites de Stock. Les prix viennent de Produits. La réponse 201 contient la commande avec son montant calculé et ses lignes figées.

Le paiement prend `{ "mode": "carte_test" }` ou le mode refusé. Il renvoie 200 pour une commande payée et 402 pour un refus. Le stock est confirmé ou libéré avant de terminer le changement d’état de la commande. Une panne renvoie 503 et le client peut reprendre la même opération. Un changement de mode après la première tentative donne 409.

Le formulaire du Front utilise uniquement les numéros fictifs proposés et le code de test 123. Il sert à la démonstration du parcours. Les coordonnées saisies restent dans la page. L’appel à Commandes ne contient que `mode` et refuse tout autre champ. L’appel interne à Paiement garde les quatre champs métier prévus.

Transitions gestionnaire autorisées `payee` vers `en_preparation`, puis `expediee`, puis `livree`. Chaque demande contient `{ "statut": "en_preparation" }` avec l’état suivant attendu. Les transitions invalides donnent 409.

## Local

Le lanceur `npm run dev` active `POST /api/demo/connexion` sur Produits, avec `{ "compte": "client" }`, `client2` ou `gestionnaire`. Cette route existe uniquement en mode local, lequel est interdit avec `NODE_ENV=production`. Les tests automatisés utilisent le même mécanisme et des données temporaires. Les identifiants de démonstration ne sont pas des comptes Entra ID.
