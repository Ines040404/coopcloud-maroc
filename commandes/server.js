import { randomUUID } from "node:crypto";
import { createRepository } from "./repository.js";
import {
  createApp,
  finish,
  asyncRoute,
  auth,
  own,
  requireValue,
  uuid,
  modes,
  call,
  ApiError,
} from "./common.js";
const repo = await createRepository({ commandes: [] });
const app = createApp("commandes", repo);
const remoteKey = process.env.SERVICE_API_KEY;
app.post(
  "/api/commandes",
  auth("client"),
  asyncRoute(async (req, res) => {
    const id = req.get("Idempotency-Key"),
      lignes = req.body?.lignes;
    requireValue(
      uuid(id),
      "Un UUID Idempotency-Key est requis pour créer une commande.",
    );
    requireValue(
      Array.isArray(lignes) &&
        lignes.length > 0 &&
        lignes.length <= 50 &&
        lignes.every(
          (l) =>
            uuid(l.produitId) &&
            Number.isInteger(l.quantite) &&
            l.quantite > 0 &&
            l.quantite <= 1000,
        ),
      "Lignes de commande invalides.",
    );
    requireValue(
      new Set(lignes.map((l) => l.produitId)).size === lignes.length,
      "Un produit doit apparaître une seule fois.",
    );
    const canonical = lignes
      .map((l) => ({ produitId: l.produitId, quantite: l.quantite }))
      .sort((a, b) => a.produitId.localeCompare(b.produitId));
    let order = (await repo.read()).commandes.find((o) => o.id === id);
    if (order) {
      own(order, req.user);
      if (JSON.stringify(order.demande) !== JSON.stringify(canonical))
        throw new ApiError(
          409,
          "CLE_DEJA_UTILISEE",
          "Cette clé correspond à une autre commande.",
        );
    } else {
      const detailed = [];
      for (const line of canonical) {
        const p = await call(
          process.env.PRODUITS_URL,
          `/api/produits/${line.produitId}`,
          remoteKey,
          undefined,
          "GET",
        );
        detailed.push({ ...line, nom: p.nom, prix: p.prix });
      }
      const totalCentimes = detailed.reduce(
        (sum, l) => sum + Math.round(l.prix * 100) * l.quantite,
        0,
      );
      order = await repo.transaction((s) => {
        const concurrent = s.commandes.find((o) => o.id === id);
        if (concurrent) {
          own(concurrent, req.user);
          if (JSON.stringify(concurrent.demande) !== JSON.stringify(canonical))
            throw new ApiError(
              409,
              "CLE_DEJA_UTILISEE",
              "Commande différente.",
            );
          return concurrent;
        }
        const o = {
          id,
          clientOid: req.user.oid,
          demande: canonical,
          lignes: detailed,
          montant: totalCentimes / 100,
          statut: "reservation_en_cours",
          creeLe: new Date().toISOString(),
        };
        s.commandes.push(o);
        return o;
      });
    }
    if (order.statut === "reservation_en_cours") {
      await call(process.env.STOCK_URL, "/api/stock/reserver", remoteKey, {
        commandeId: id,
        lignes: canonical,
      });
      order = await repo.transaction((s) => {
        const o = s.commandes.find((o) => o.id === id);
        if (o.statut === "reservation_en_cours")
          o.statut = "en_attente_paiement";
        return o;
      });
    }
    res.status(201).json(order);
  }),
);
app.get(
  "/api/commandes/mes",
  auth("client"),
  asyncRoute(async (req, res) =>
    res.json(
      (await repo.read()).commandes.filter((o) => o.clientOid === req.user.oid),
    ),
  ),
);
app.get(
  "/api/commandes/recues",
  auth("gestionnaire"),
  asyncRoute(async (req, res) => res.json((await repo.read()).commandes)),
);
app.get(
  "/api/commandes/:id",
  auth("client"),
  asyncRoute(async (req, res) =>
    res.json(
      own(
        (await repo.read()).commandes.find((o) => o.id === req.params.id),
        req.user,
      ),
    ),
  ),
);
app.post(
  "/api/commandes/:id/payer",
  auth("client"),
  asyncRoute(async (req, res) => {
    const mode = req.body?.mode;
    requireValue(modes.includes(mode), "Mode de paiement inconnu.");
    requireValue(
      Object.keys(req.body).every((field) => field === "mode"),
      "Seul le scénario de simulation est attendu.",
    );
    let order = await repo.transaction((s) => {
      const o = own(
        s.commandes.find((o) => o.id === req.params.id),
        req.user,
      );
      if (o.statut === "reservation_en_cours")
        throw new ApiError(
          409,
          "RESERVATION_EN_COURS",
          "Rejouez la création de la commande.",
        );
      if (o.mode && o.mode !== mode)
        throw new ApiError(
          409,
          "MODE_DIFFERENT",
          "Cette commande possède déjà une tentative avec un autre mode.",
        );
      o.mode = mode;
      if (o.statut === "en_attente_paiement") o.statut = "paiement_en_cours";
      return o;
    });
    if (
      ["payee", "en_preparation", "expediee", "livree"].includes(order.statut)
    )
      return res.json(order);
    if (order.statut === "echec_paiement")
      return res.status(402).json({
        erreur: "PAIEMENT_REFUSE",
        message: "Paiement de test refusé. Créez une nouvelle commande.",
        commande: order,
      });
    let paiement;
    try {
      paiement = await call(
        process.env.PAIEMENT_URL,
        "/api/paiements",
        remoteKey,
        {
          commandeId: order.id,
          clientOid: order.clientOid,
          montant: order.montant,
          mode,
        },
        "POST",
        { "Idempotency-Key": order.id },
      );
    } catch (error) {
      if (error.status !== 402) throw error;
      await call(process.env.STOCK_URL, "/api/stock/liberer", remoteKey, {
        commandeId: order.id,
      });
      order = await repo.transaction((s) => {
        const o = s.commandes.find((o) => o.id === order.id);
        o.statut = "echec_paiement";
        return o;
      });
      return res.status(402).json({
        erreur: "PAIEMENT_REFUSE",
        message: "Paiement refusé. Le stock réservé a été libéré.",
        commande: order,
      });
    }
    await call(process.env.STOCK_URL, "/api/stock/confirmer", remoteKey, {
      commandeId: order.id,
    });
    order = await repo.transaction((s) => {
      const o = s.commandes.find((o) => o.id === order.id);
      if (!["en_preparation", "expediee", "livree"].includes(o.statut))
        o.statut = "payee";
      o.paiementId = paiement.id;
      return o;
    });
    res.json(order);
  }),
);
app.patch(
  "/api/commandes/:id/statut",
  auth("gestionnaire"),
  asyncRoute(async (req, res) => {
    res.json(
      await repo.transaction((s) => {
        const o = s.commandes.find((o) => o.id === req.params.id);
        if (!o)
          throw new ApiError(
            404,
            "COMMANDE_INTROUVABLE",
            "Commande introuvable.",
          );
        const next = {
          payee: "en_preparation",
          en_preparation: "expediee",
          expediee: "livree",
        }[o.statut];
        if (!next || req.body?.statut !== next)
          throw new ApiError(
            409,
            "TRANSITION_INVALIDE",
            "Transition de commande invalide.",
          );
        o.statut = next;
        return o;
      }),
    );
  }),
);
finish(app, Number(process.env.PORT || 3004));
