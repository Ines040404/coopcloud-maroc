import { PublicClientApplication } from "@azure/msal-browser";
import { normalizeSession } from "./utils/sessionIdentity";
const configured = import.meta.env.VITE_AUTH_MODE === "entra";
export const localDemo = !configured;
const urls = localDemo ? { produits: "", stock: "", paiement: "", commandes: "" } : {
  produits: import.meta.env.VITE_PRODUITS_URL || "http://localhost:3003",
  stock: import.meta.env.VITE_STOCK_URL || "http://localhost:3002",
  paiement: import.meta.env.VITE_PAIEMENT_URL || "http://localhost:3001",
  commandes: import.meta.env.VITE_COMMANDES_URL || "http://localhost:3004",
};
let msal;
async function getMsal() {
  if (!msal) {
    msal = new PublicClientApplication({
      auth: {
        clientId: import.meta.env.VITE_ENTRA_CLIENT_ID,
        authority: `https://login.microsoftonline.com/${import.meta.env.VITE_ENTRA_TENANT_ID}`,
        redirectUri: window.location.origin,
      },
      cache: { cacheLocation: "sessionStorage" },
    });
    await msal.initialize();
  }
  return msal;
}
const scopes = () => [import.meta.env.VITE_ENTRA_SCOPE];
export function session() {
  try {
    return normalizeSession(
      JSON.parse(sessionStorage.getItem("tiziri.session")),
    );
  } catch {
    return null;
  }
}
export async function login(compte) {
  let data;
  if (localDemo)
    data = await api(
      "produits",
      "/api/demo/connexion",
      { method: "POST", body: { compte } },
      false,
    );
  else {
    const client = await getMsal();
    const result = await client.loginPopup({ scopes: scopes() });
    const access = await client.acquireTokenSilent({
      account: result.account,
      scopes: scopes(),
    });
    data = {
      token: access.accessToken,
      nom: result.account.name || result.account.username,
    };
  }
  data = normalizeSession(data);
  if (!data)
    throw new Error(
      "Votre compte doit posséder le rôle client ou gestionnaire.",
    );
  sessionStorage.setItem("tiziri.session", JSON.stringify(data));
  return data;
}
export async function logout() {
  sessionStorage.removeItem("tiziri.session");
  if (!localDemo && msal) await msal.logoutPopup();
}
export async function api(service, path, options = {}, authenticated = true) {
  const current = session();
  let token = current?.token;
  if (configured && authenticated && current) {
    const client = await getMsal();
    const account = client.getAllAccounts()[0];
    if (account) {
      try {
        token = (await client.acquireTokenSilent({ account, scopes: scopes() }))
          .accessToken;
      } catch {
        throw new Error("Votre connexion a expiré. Reconnectez-vous.");
      }
    }
  }
  let response;
  try {
    response = await fetch(urls[service] + path, {
      ...options,
      headers: {
        "Content-Type": "application/json",
        ...(authenticated && token ? { Authorization: `Bearer ${token}` } : {}),
        ...options.headers,
      },
      ...(options.body === undefined
        ? {}
        : { body: JSON.stringify(options.body) }),
      signal: AbortSignal.timeout(25000),
    });
  } catch {
    throw new Error(
      "Le service est indisponible. Vérifiez que les API sont démarrées, puis réessayez.",
    );
  }
  if (response.status === 204) return null;
  const data = await response.json();
  if (!response.ok) {
    const error = new Error(data.message || "La demande a échoué.");
    error.status = response.status;
    error.data = data;
    throw error;
  }
  return data;
}
