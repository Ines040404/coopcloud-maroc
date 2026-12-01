# Contrat d’API de CoopCloud Maroc

Brouillon à valider avec B.

## Stock — personne A

| Méthode | Route | Fonction |
|---|---|---|
| GET | /api/stock/{produitId} | Consulter la quantité disponible |
| PUT | /api/stock/{produitId} | Mettre à jour le stock d’un produit |
| POST | /api/stock/reserver | Réserver des unités pour une commande |
| POST | /api/stock/liberer | Libérer les unités réservées |
| GET | /api/stock/alertes | Consulter les alertes de seuil |

## Paiement — personne A

| Méthode | Route | Fonction |
|---|---|---|
| POST | /api/paiements | Simuler le paiement d’une commande |
| GET | /api/paiements/mes | Lister les paiements du client connecté |
| GET | /api/paiements/{id} | Consulter un paiement du client |
| GET | /api/paiements/{id}/recu | Consulter le reçu correspondant |

## Exemple à valider avec B

Un produit a 10 unités disponibles. Si Commandes en réserve 2, il en reste 8.
Si le paiement réussit, il en reste 8. Si le paiement est refusé,
Commandes libère la réservation et la disponibilité revient à 10.
