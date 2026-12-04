import { randomUUID } from "node:crypto";
import { createRepository } from "./repository.js";
import {
  createApp,
  finish,
  asyncRoute,
  apiKey,
  auth,
  own,
  requireValue,
  uuid,
  cents,
  modes,
  ApiError,
} from "./common.js";
const repo = await createRepository({ paiements: [] });
const app = createApp("paiement", repo);
app.post(
  "/api/paiements",
  apiKey(process.env.COMMANDES_API_KEY),
  asyncRoute(async (req, res) => {
    const { commandeId, clientOid, montant, mode } = req.body || {};
    requireValue(
      uuid(commandeId) && uuid(clientOid),
      "commandeId et clientOid doivent être des UUID.",
    );
    requireValue(
      req.get("Idempotency-Key") === commandeId,
      "Idempotency-Key doit être égal à commandeId.",
    );
    const montantCentimes = cents(montant);
    requireValue(modes.includes(mode), "Mode inconnu.");
    requireValue(
      Object.keys(req.body).every((k) =>
        ["commandeId", "clientOid", "montant", "mode"].includes(k),
      ),
      "Champ de paiement inconnu.",
    );
    const result = await repo.transaction((state) => {
      const old = state.paiements.find((p) => p.commandeId === commandeId);
      if (old) {
        if (
          old.clientOid !== clientOid ||
          old.montantCentimes !== montantCentimes ||
          old.mode !== mode
        )
          throw new ApiError(
            409,
            "CLE_DEJA_UTILISEE",
            "Cette commande possède déjà un autre résultat de paiement.",
          );
        return { paiement: old, rejeu: true };
      }
      const paiement = {
        id: randomUUID(),
        commandeId,
        clientOid,
        montant: montantCentimes / 100,
        montantCentimes,
        devise: "MAD",
        mode,
        statut: mode === "carte_refusee_test" ? "refuse" : "accepte",
        creeLe: new Date().toISOString(),
      };
      state.paiements.push(paiement);
      return { paiement, rejeu: false };
    });
    if (result.paiement.statut === "refuse")
      return res
        .status(402)
        .json({
          erreur: "PAIEMENT_REFUSE",
          message: "Le paiement de test a été refusé.",
          paiement: result.paiement,
        });
    res.status(result.rejeu ? 200 : 201).json(result.paiement);
  }),
);
app.get(
  "/api/paiements/mes",
  auth("client"),
  asyncRoute(async (req, res) =>
    res.json(
      (await repo.read()).paiements.filter((p) => p.clientOid === req.user.oid),
    ),
  ),
);
app.get(
  "/api/paiements/:id/recu",
  auth("client"),
  asyncRoute(async (req, res) => {
    const p = own(
      (await repo.read()).paiements.find((p) => p.id === req.params.id),
      req.user,
    );
    if (p.statut !== "accepte")
      throw new ApiError(
        409,
        "RECU_INDISPONIBLE",
        "Le reçu est disponible pour un paiement accepté.",
      );
    res.json({
      numeroRecu: `TA-${p.id}`,
      cooperative: "Tiziri Argan",
      paiementId: p.id,
      commandeId: p.commandeId,
      montant: p.montant,
      devise: p.devise,
      date: p.creeLe,
      mention: "Paiement simulé — démonstration pédagogique",
    });
  }),
);
app.get(
  "/api/paiements/:id",
  auth("client"),
  asyncRoute(async (req, res) =>
    res.json(
      own(
        (await repo.read()).paiements.find((p) => p.id === req.params.id),
        req.user,
      ),
    ),
  ),
);
finish(app, Number(process.env.PORT || 3001));
