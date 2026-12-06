import { table, num } from "./relational-schema.js";
const tables = [
  table(
    "stocks",
    ["produit_id"],
    `produit_id TEXT(36) PRIMARY KEY, nom TEXT(2000) NOT NULL,
quantite INTEGER NOT NULL CHECK(quantite >= 0), seuil INTEGER NOT NULL CHECK(seuil >= 0)`,
  ),
  table(
    "reservations",
    ["commande_id"],
    `commande_id TEXT(36) PRIMARY KEY,
statut TEXT(16) NOT NULL CHECK(statut IN ('reservee','confirmee','liberee'))`,
  ),
  table(
    "reservation_lignes",
    ["commande_id", "produit_id"],
    `commande_id TEXT(36) NOT NULL, produit_id TEXT(36) NOT NULL,
quantite INTEGER NOT NULL CHECK(quantite > 0), PRIMARY KEY(commande_id,produit_id),
FOREIGN KEY(commande_id) REFERENCES reservations(commande_id), FOREIGN KEY(produit_id) REFERENCES stocks(produit_id)`,
  ),
  table(
    "alertes",
    ["id"],
    `id TEXT(36) PRIMARY KEY, produit_id TEXT(36) NOT NULL, nom TEXT(2000) NOT NULL,
quantite_restante INTEGER NOT NULL CHECK(quantite_restante >= 0), seuil INTEGER NOT NULL CHECK(seuil >= 0),
date_alerte TEXT(30) NOT NULL, lue INTEGER NOT NULL CHECK(lue IN (0,1)), FOREIGN KEY(produit_id) REFERENCES stocks(produit_id)`,
  ),
];
export const schema = {
  tables,
  encode: (s) => ({
    stocks: s.stocks.map((p) => ({
      produit_id: p.produitId,
      nom: p.nom,
      quantite: p.quantite,
      seuil: p.seuil,
    })),
    reservations: s.reservations.map((r) => ({
      commande_id: r.commandeId,
      statut: r.statut,
    })),
    reservation_lignes: s.reservations.flatMap((r) =>
      r.lignes.map((l) => ({
        commande_id: r.commandeId,
        produit_id: l.produitId,
        quantite: l.quantite,
      })),
    ),
    alertes: s.alertes.map((a) => ({
      id: a.id,
      produit_id: a.produitId,
      nom: a.nom,
      quantite_restante: a.quantiteRestante,
      seuil: a.seuil,
      date_alerte: a.date,
      lue: a.lue ? 1 : 0,
    })),
  }),
  decode: (r) => ({
    stocks: r.stocks.map((p) => ({
      produitId: p.produit_id,
      nom: p.nom,
      quantite: num(p.quantite),
      seuil: num(p.seuil),
    })),
    reservations: r.reservations.map((a) => ({
      commandeId: a.commande_id,
      statut: a.statut,
      lignes: r.reservation_lignes
        .filter((l) => l.commande_id === a.commande_id)
        .map((l) => ({ produitId: l.produit_id, quantite: num(l.quantite) }))
        .sort((a, b) => a.produitId.localeCompare(b.produitId)),
    })),
    alertes: r.alertes.map((a) => ({
      id: a.id,
      produitId: a.produit_id,
      nom: a.nom,
      quantiteRestante: num(a.quantite_restante),
      seuil: num(a.seuil),
      date: a.date_alerte,
      lue: num(a.lue) === 1,
    })),
  }),
};
