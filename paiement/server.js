const express = require("express");

const app = express();
const port = process.env.PORT || 3001;

app.get("/health", (req, res) => {
  res.json({ service: "paiement", etat: "ok" });
});

app.listen(port, () => {
  console.log(`Paiement démarré sur http://localhost:${port}`);
});
app.use(express.json());

const { randomUUID } = require("node:crypto");
const paiements = new Map();

app.post("/api/paiements", (req, res) => {
  const cle = req.get("Idempotency-Key");
  const { commandeId, montant } = req.body || {};

  if (!cle || typeof commandeId !== "string" || !commandeId.trim() ||
      !Number.isFinite(montant) || montant <= 0) {
    return res.status(400).json({
      erreur: "REQUETE_INVALIDE",
      message: "Indique une clé Idempotency-Key, un commandeId et un montant positif."
    });
  }

  const precedent = paiements.get(cle);
  if (precedent) {
    if (precedent.commandeId !== commandeId || precedent.montant !== montant) {
      return res.status(409).json({
        erreur: "CLE_DEJA_UTILISEE",
        message: "Cette clé correspond déjà à un autre paiement."
      });
    }
    return res.status(200).json(precedent);
  }

  const paiement = {
    id: randomUUID(),
    commandeId,
    montant,
    devise: "MAD",
    statut: "accepte"
  };

  paiements.set(cle, paiement);
  return res.status(201).json(paiement);
});
app.get("/api/paiements/:id", (req, res) => {
  const paiement = Array.from(paiements.values()).find(
    (element) => element.id === req.params.id
  );

  if (!paiement) {
    return res.status(404).json({
      erreur: "PAIEMENT_INTROUVABLE",
      message: "Aucun paiement ne correspond à cet identifiant."
    });
  }

  return res.status(200).json(paiement);
});
app.get("/api/paiements/:id/recu", (req, res) => {
  const paiement = Array.from(paiements.values()).find(
    (element) => element.id === req.params.id
  );

  if (!paiement) {
    return res.status(404).json({
      erreur: "PAIEMENT_INTROUVABLE",
      message: "Aucun paiement ne correspond à cet identifiant."
    });
  }

  return res.status(200).json({
    numeroRecu: `RECU-${paiement.id}`,
    paiementId: paiement.id,
    commandeId: paiement.commandeId,
    montant: paiement.montant,
    devise: paiement.devise,
    statut: paiement.statut
  });
});
