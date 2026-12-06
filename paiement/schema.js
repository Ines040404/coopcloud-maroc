import { table, num, cents } from "./relational-schema.js";
const tables = [
  table(
    "paiements",
    ["id"],
    `
id TEXT(36) PRIMARY KEY, commande_id TEXT(36) NOT NULL UNIQUE, client_oid TEXT(36) NOT NULL,
montant DECIMAL(16,2) NOT NULL CHECK(montant > 0), devise TEXT(3) NOT NULL CHECK(devise='MAD'),
mode TEXT(30) NOT NULL CHECK(mode IN ('carte_test','carte_refusee_test')),
statut TEXT(16) NOT NULL CHECK(statut IN ('accepte','refuse')), cree_le TEXT(30) NOT NULL
`,
  ),
];
export const schema = {
  tables,
  encode: (s) => ({
    paiements: s.paiements.map((p) => ({
      id: p.id,
      commande_id: p.commandeId,
      client_oid: p.clientOid,
      montant: p.montantCentimes / 100,
      devise: p.devise,
      mode: p.mode,
      statut: p.statut,
      cree_le: p.creeLe,
    })),
  }),
  decode: (r) => ({
    paiements: r.paiements.map((p) => ({
      id: p.id,
      commandeId: p.commande_id,
      clientOid: p.client_oid,
      montant: num(p.montant),
      montantCentimes: cents(p.montant),
      devise: p.devise,
      mode: p.mode,
      statut: p.statut,
      creeLe: p.cree_le,
    })),
  }),
};
