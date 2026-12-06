import { table, num, optional } from "./relational-schema.js";
const tables = [
  table(
    "produits",
    ["id"],
    `id TEXT(36) PRIMARY KEY, slug TEXT(255) NULL, nom TEXT(2000) NOT NULL,
description TEXT(2000) NOT NULL, ingredients TEXT(2000) NOT NULL, categorie TEXT(2000) NOT NULL,
format TEXT(2000) NOT NULL, prix DECIMAL(16,2) NOT NULL CHECK(prix > 0), image_url TEXT(4000) NOT NULL,
actif INTEGER NOT NULL CHECK(actif IN (0,1))`,
  ),
  table(
    "cooperative",
    ["id"],
    `id INTEGER PRIMARY KEY CHECK(id=1), nom TEXT(2000) NOT NULL,
presentation TEXT(3000) NOT NULL, histoire TEXT(3000) NOT NULL, contact TEXT(3000) NOT NULL`,
  ),
];
export const schema = {
  tables,
  encode: (s) => ({
    produits: s.produits.map((p) => ({
      id: p.id,
      slug: p.slug ?? null,
      nom: p.nom,
      description: p.description,
      ingredients: p.ingredients,
      categorie: p.categorie,
      format: p.format,
      prix: p.prix,
      image_url: p.imageUrl,
      actif: p.actif ? 1 : 0,
    })),
    cooperative: [
      {
        id: 1,
        nom: s.cooperative.nom,
        presentation: s.cooperative.presentation,
        histoire: s.cooperative.histoire,
        contact: s.cooperative.contact,
      },
    ],
  }),
  decode: (r) => ({
    produits: r.produits.map((p) => ({
      id: p.id,
      ...optional("slug", p.slug),
      nom: p.nom,
      description: p.description,
      ingredients: p.ingredients,
      categorie: p.categorie,
      format: p.format,
      prix: num(p.prix),
      imageUrl: p.image_url,
      actif: num(p.actif) === 1,
    })),
    cooperative: r.cooperative.length
      ? {
          nom: r.cooperative[0].nom,
          presentation: r.cooperative[0].presentation,
          histoire: r.cooperative[0].histoire,
          contact: r.cooperative[0].contact,
        }
      : null,
  }),
};
