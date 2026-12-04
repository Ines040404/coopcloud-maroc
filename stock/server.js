import { readFileSync } from "node:fs";
import { randomUUID } from "node:crypto";
import { createRepository } from "./repository.js";
import {
  createApp,
  finish,
  asyncRoute,
  auth,
  apiKey,
  requireValue,
  uuid,
  ApiError,
} from "./common.js";
const catalogue = JSON.parse(
  readFileSync(new URL("./catalogue.json", import.meta.url)),
);
const repo = await createRepository({
  stocks: catalogue.map((p, i) => ({
    produitId: p.id,
    nom: p.nom,
    quantite: i === 0 ? 7 : 30,
    seuil: 5,
  })),
  reservations: [],
  alertes: [],
});
const app = createApp("stock", repo);
const key = apiKey(process.env.COMMANDES_API_KEY);
function alert(state, stock) {
  const old = state.alertes.find(
    (a) => a.produitId === stock.produitId && !a.lue,
  );
  if (stock.quantite <= stock.seuil) {
    const values = {
      quantiteRestante: stock.quantite,
      seuil: stock.seuil,
      date: new Date().toISOString(),
    };
    if (old) Object.assign(old, values);
    else
      state.alertes.push({
        id: randomUUID(),
        produitId: stock.produitId,
        nom: stock.nom,
        lue: false,
        ...values,
      });
  }
}
app.get(
  "/api/stock/alertes",
  auth("gestionnaire"),
  asyncRoute(async (req, res) => res.json((await repo.read()).alertes)),
);
app.patch(
  "/api/stock/alertes/:id",
  auth("gestionnaire"),
  asyncRoute(async (req, res) => {
    res.json(
      await repo.transaction((s) => {
        const a = s.alertes.find((a) => a.id === req.params.id);
        if (!a)
          throw new ApiError(404, "ALERTE_INTROUVABLE", "Alerte introuvable.");
        a.lue = true;
        return a;
      }),
    );
  }),
);
app.get(
  "/api/stock",
  auth("gestionnaire"),
  asyncRoute(async (req, res) => res.json((await repo.read()).stocks)),
);
app.get(
  "/api/stock/:produitId",
  asyncRoute(async (req, res) => {
    const stock = (await repo.read()).stocks.find(
      (p) => p.produitId === req.params.produitId,
    );
    if (!stock)
      throw new ApiError(404, "STOCK_INTROUVABLE", "Ligne de stock absente.");
    res.json(stock);
  }),
);
app.put(
  "/api/stock/:produitId",
  auth("gestionnaire"),
  asyncRoute(async (req, res) => {
    const { quantite, seuil, nom } = req.body || {};
    requireValue(
      uuid(req.params.produitId) &&
        Number.isInteger(quantite) &&
        quantite >= 0 &&
        quantite <= 100000 &&
        Number.isInteger(seuil) &&
        seuil >= 0 &&
        seuil <= 100000,
      "Quantité et seuil entiers positifs ou nuls attendus.",
    );
    res.json(
      await repo.transaction((s) => {
        let stock = s.stocks.find((p) => p.produitId === req.params.produitId);
        if (!stock) {
          requireValue(
            typeof nom === "string" && nom.trim(),
            "Nom requis pour une nouvelle ligne.",
          );
          stock = { produitId: req.params.produitId, nom };
          s.stocks.push(stock);
        }
        Object.assign(stock, { quantite, seuil });
        alert(s, stock);
        return stock;
      }),
    );
  }),
);
app.post(
  "/api/stock/reserver",
  key,
  asyncRoute(async (req, res) => {
    const { commandeId, lignes } = req.body || {};
    requireValue(
      uuid(commandeId) &&
        Array.isArray(lignes) &&
        lignes.length > 0 &&
        lignes.length <= 50,
      "Commande et lignes requises.",
    );
    requireValue(
      lignes.every(
        (l) =>
          uuid(l.produitId) &&
          Number.isInteger(l.quantite) &&
          l.quantite > 0 &&
          l.quantite <= 1000,
      ),
      "Lignes de stock invalides.",
    );
    requireValue(
      new Set(lignes.map((l) => l.produitId)).size === lignes.length,
      "Un produit doit apparaître une seule fois.",
    );
    const sorted = lignes
      .map((l) => ({ produitId: l.produitId, quantite: l.quantite }))
      .sort((a, b) => a.produitId.localeCompare(b.produitId));
    res.json(
      await repo.transaction((s) => {
        const old = s.reservations.find((r) => r.commandeId === commandeId);
        if (old) {
          if (JSON.stringify(old.lignes) !== JSON.stringify(sorted))
            throw new ApiError(
              409,
              "RESERVATION_DIFFERENTE",
              "Réservation différente pour la même commande.",
            );
          if (old.statut === "liberee")
            throw new ApiError(
              409,
              "RESERVATION_LIBEREE",
              "Cette réservation a été libérée.",
            );
          return old;
        }
        for (const line of sorted) {
          const stock = s.stocks.find((p) => p.produitId === line.produitId);
          if (!stock || stock.quantite < line.quantite)
            throw new ApiError(
              409,
              "STOCK_INSUFFISANT",
              "Quantité disponible insuffisante.",
            );
        }
        for (const line of sorted) {
          const stock = s.stocks.find((p) => p.produitId === line.produitId);
          stock.quantite -= line.quantite;
          alert(s, stock);
        }
        const r = { commandeId, lignes: sorted, statut: "reservee" };
        s.reservations.push(r);
        return r;
      }),
    );
  }),
);
for (const [action, status] of [
  ["confirmer", "confirmee"],
  ["liberer", "liberee"],
]) {
  app.post(
    `/api/stock/${action}`,
    key,
    asyncRoute(async (req, res) => {
      requireValue(uuid(req.body?.commandeId), "commandeId invalide.");
      res.json(
        await repo.transaction((s) => {
          const r = s.reservations.find(
            (r) => r.commandeId === req.body.commandeId,
          );
          if (!r)
            throw new ApiError(
              404,
              "RESERVATION_INTROUVABLE",
              "Réservation introuvable.",
            );
          if (r.statut === status) return r;
          if (r.statut !== "reservee")
            throw new ApiError(
              409,
              "RESERVATION_TERMINEE",
              "Réservation déjà terminée.",
            );
          if (action === "liberer")
            for (const line of r.lignes) {
              const stock = s.stocks.find(
                (p) => p.produitId === line.produitId,
              );
              stock.quantite += line.quantite;
              for (const a of s.alertes.filter(
                (a) => a.produitId === line.produitId && !a.lue,
              )) {
                a.quantiteRestante = stock.quantite;
                if (stock.quantite > stock.seuil) a.lue = true;
              }
            }
          r.statut = status;
          return r;
        }),
      );
    }),
  );
}
finish(app, Number(process.env.PORT || 3002));
