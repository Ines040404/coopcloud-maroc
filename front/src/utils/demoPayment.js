export const demoCards = {
  carte_test: "4242 4242 4242 4242",
  carte_refusee_test: "4000 0000 0000 0002",
};

export function demoPaymentFields(mode = "carte_test") {
  return {
    titulaire: "Client de démonstration",
    numero: demoCards[mode],
    expiration: `12/${String(new Date().getFullYear() + 2).slice(-2)}`,
    cryptogramme: "123",
  };
}

export function validateDemoPayment(fields, mode) {
  if (!demoCards[mode]) return "Choisissez un résultat de simulation.";
  if (!fields.titulaire.trim())
    return "Renseignez un nom fictif pour le titulaire.";
  if (fields.numero.replace(/\s/g, "") !== demoCards[mode].replace(/\s/g, "")) {
    return "Utilisez le numéro fictif indiqué pour ce scénario, ou cliquez sur Préremplir.";
  }
  if (!/^\d{2}\/\d{2}$/.test(fields.expiration))
    return "Indiquez une date de test au format MM/AA.";
  const [month, year] = fields.expiration.split("/").map(Number);
  if (
    month < 1 ||
    month > 12 ||
    new Date(2000 + year, month, 1) <= new Date()
  ) {
    return "Indiquez une date de test future.";
  }
  if (fields.cryptogramme !== "123")
    return "Le code de sécurité de démonstration est 123.";
  return "";
}
