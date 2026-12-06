import { table, num, optional } from "./relational-schema.js";
const tables = [
  table(
    "commandes",
    ["id"],
    `id TEXT(36) PRIMARY KEY, client_oid TEXT(36) NOT NULL,
montant DECIMAL(16,2) NOT NULL CHECK(montant > 0), statut TEXT(40) NOT NULL
CHECK(statut IN ('reservation_en_cours','en_attente_paiement','paiement_en_cours','payee','echec_paiement','en_preparation','expediee','livree')),
cree_le TEXT(30) NOT NULL, mode TEXT(30) NULL CHECK(mode IN ('carte_test','carte_refusee_test')), paiement_id TEXT(36) NULL`,
  ),
  table(
    "commande_lignes",
    ["commande_id", "produit_id"],
    `commande_id TEXT(36) NOT NULL, produit_id TEXT(36) NOT NULL,
nom TEXT(2000) NOT NULL, quantite INTEGER NOT NULL CHECK(quantite > 0), prix DECIMAL(16,2) NOT NULL CHECK(prix > 0),
PRIMARY KEY(commande_id,produit_id), FOREIGN KEY(commande_id) REFERENCES commandes(id)`,
  ),
];
export const schema = {
  tables,
  encode: (s) => ({
    commandes: s.commandes.map((o) => ({
      id: o.id,
      client_oid: o.clientOid,
      montant: o.montant,
      statut: o.statut,
      cree_le: o.creeLe,
      mode: o.mode ?? null,
      paiement_id: o.paiementId ?? null,
    })),
    commande_lignes: s.commandes.flatMap((o) =>
      o.lignes.map((l) => ({
        commande_id: o.id,
        produit_id: l.produitId,
        nom: l.nom,
        quantite: l.quantite,
        prix: l.prix,
      })),
    ),
  }),
  decode: (r) => ({
    commandes: r.commandes.map((o) => {
      const lignes = r.commande_lignes
        .filter((l) => l.commande_id === o.id)
        .map((l) => ({
          produitId: l.produit_id,
          nom: l.nom,
          quantite: num(l.quantite),
          prix: num(l.prix),
        }))
        .sort((a, b) => a.produitId.localeCompare(b.produitId));
      return {
        id: o.id,
        clientOid: o.client_oid,
        montant: num(o.montant),
        statut: o.statut,
        creeLe: o.cree_le,
        ...optional("mode", o.mode),
        ...optional("paiementId", o.paiement_id),
        lignes,
        demande: lignes.map((l) => ({
          produitId: l.produitId,
          quantite: l.quantite,
        })),
      };
    }),
  }),
};
