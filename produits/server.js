import { readFileSync } from "node:fs";
import { randomUUID } from "node:crypto";
import { createRepository } from "./repository.js";
import {
  createApp,
  finish,
  asyncRoute,
  auth,
  cents,
  requireValue,
  ApiError,
} from "./common.js";
const catalogue = JSON.parse(
  readFileSync(new URL("./catalogue.json", import.meta.url)),
);
const repo = await createRepository({
  produits: catalogue,
  cooperative: {
    nom: "Tiziri Argan",
    presentation:
      "Une coopérative marocaine dédiée aux soins cosmétiques à l’argan et aux ingrédients bio.",
    histoire:
      "Nous imaginons des rituels de soin inspirés du savoir-faire marocain. Ce site présente une coopérative et un catalogue de démonstration.",
    contact: "Contact à renseigner",
  },
});
const app = createApp("produits", repo);
app.get(
  "/api/cooperative",
  asyncRoute(async (req, res) => res.json((await repo.read()).cooperative)),
);
app.put(
  "/api/cooperative",
  auth("gestionnaire"),
  asyncRoute(async (req, res) => {
    const { presentation, histoire, contact } = req.body || {};
    requireValue(
      [presentation, histoire, contact].every(
        (v) => typeof v === "string" && v.trim().length > 0 && v.length <= 3000,
      ),
      "Textes de présentation requis (3000 caractères au maximum).",
    );
    res.json(
      await repo.transaction(
        (s) =>
          (s.cooperative = {
            ...s.cooperative,
            presentation,
            histoire,
            contact,
          }),
      ),
    );
  }),
);
app.get(
  "/api/produits",
  asyncRoute(async (req, res) => {
    const all = req.query.tous === "true";
    if (all)
      return auth("gestionnaire")(req, res, async (error) => {
        if (error)
          return res
            .status(error.status || 401)
            .json({ erreur: error.code, message: error.message });
        try {
          res.json((await repo.read()).produits);
        } catch {
          res
            .status(503)
            .json({
              erreur: "BASE_INDISPONIBLE",
              message: "Catalogue indisponible.",
            });
        }
      });
    const list = (await repo.read()).produits.filter(
      (p) =>
        p.actif &&
        (!req.query.categorie || p.categorie === req.query.categorie),
    );
    res.json(list);
  }),
);
app.get(
  "/api/produits/:id",
  asyncRoute(async (req, res) => {
    const p = (await repo.read()).produits.find(
      (p) => p.id === req.params.id && p.actif,
    );
    if (!p)
      throw new ApiError(404, "PRODUIT_INTROUVABLE", "Produit introuvable.");
    res.json(p);
  }),
);
function fields(body) {
  const { nom, description, ingredients, categorie, format, prix, imageUrl } =
    body || {};
  requireValue(
    [nom, description, ingredients, categorie, format].every(
      (v) => typeof v === "string" && v.trim() && v.length <= 2000,
    ),
    "Tous les champs du produit sont requis.",
  );
  cents(prix);
  requireValue(
    typeof imageUrl === "string" &&
      (/^\/images\/produits\/[a-z0-9-]+\.png$/.test(imageUrl) ||
        /^https:\/\//.test(imageUrl)),
    "Image locale du catalogue ou URL HTTPS attendue.",
  );
  return { nom, description, ingredients, categorie, format, prix, imageUrl };
}
app.post(
  "/api/produits",
  auth("gestionnaire"),
  asyncRoute(async (req, res) => {
    const p = { id: randomUUID(), ...fields(req.body), actif: true };
    await repo.transaction((s) => s.produits.push(p));
    res.status(201).json(p);
  }),
);
app.put(
  "/api/produits/:id",
  auth("gestionnaire"),
  asyncRoute(async (req, res) => {
    const update = fields(req.body);
    res.json(
      await repo.transaction((s) => {
        const p = s.produits.find((p) => p.id === req.params.id);
        if (!p)
          throw new ApiError(
            404,
            "PRODUIT_INTROUVABLE",
            "Produit introuvable.",
          );
        Object.assign(p, update);
        return p;
      }),
    );
  }),
);
app.patch(
  "/api/produits/:id/desactiver",
  auth("gestionnaire"),
  asyncRoute(async (req, res) => {
    await repo.transaction((s) => {
      const p = s.produits.find((p) => p.id === req.params.id);
      if (!p)
        throw new ApiError(404, "PRODUIT_INTROUVABLE", "Produit introuvable.");
      p.actif = false;
    });
    res.status(204).end();
  }),
);
finish(app, Number(process.env.PORT || 3003));
