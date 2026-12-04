// Identité d'affichage et de rangement du panier. Les API vérifient le JWT.
export function normalizeSession(value) {
  try {
    const encoded = value.token
      .split(".")[1]
      .replace(/-/g, "+")
      .replace(/_/g, "/");
    const bytes = Uint8Array.from(atob(encoded), (character) =>
      character.charCodeAt(0),
    );
    const claims = JSON.parse(new TextDecoder().decode(bytes));
    const role = claims.roles?.includes("gestionnaire")
      ? "gestionnaire"
      : "client";
    if (
      !claims.oid ||
      !claims.roles?.includes(role) ||
      !Number.isFinite(claims.exp) ||
      claims.exp * 1000 <= Date.now()
    )
      return null;
    return { ...value, role, id: `${claims.tid || "local"}:${claims.oid}` };
  } catch {
    return null;
  }
}
