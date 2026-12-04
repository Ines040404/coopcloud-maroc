import express from "express";
import cors from "cors";
import { timingSafeEqual, randomBytes } from "node:crypto";
import { SignJWT, jwtVerify, createRemoteJWKSet } from "jose";
import { readFileSync, mkdirSync, existsSync, writeFileSync } from "node:fs";
import { dirname } from "node:path";

export class ApiError extends Error {
  constructor(status, code, message) {
    super(message);
    this.status = status;
    this.code = code;
  }
}
export const requireValue = (condition, message) => {
  if (!condition) throw new ApiError(400, "REQUETE_INVALIDE", message);
};
export const asyncRoute = (fn) => (req, res, next) =>
  Promise.resolve(fn(req, res)).catch(next);
export const uuid = (value) =>
  typeof value === "string" &&
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(
    value,
  );
export const modes = ["carte_test", "carte_refusee_test"];
export function cents(value) {
  requireValue(
    typeof value === "number" &&
      Number.isFinite(value) &&
      value > 0 &&
      value <= 9999999999.99,
    "Montant positif attendu, au maximum 9 999 999 999,99 MAD.",
  );
  const rounded = Math.round(value * 100);
  requireValue(
    /^\d+(?:\.\d{1,2})?$/.test(String(value)),
    "Deux décimales au maximum.",
  );
  return rounded;
}

const local = process.env.AUTH_MODE === "local";
if (process.env.NODE_ENV === "production" && local)
  throw new Error("AUTH_MODE=local interdit en production.");
let localSecret;
if (local) {
  const path = process.env.LOCAL_AUTH_KEY_FILE;
  if (!path)
    throw new Error("LOCAL_AUTH_KEY_FILE requis pour la démonstration locale.");
  mkdirSync(dirname(path), { recursive: true });
  if (!existsSync(path)) {
    try {
      writeFileSync(path, randomBytes(48).toString("hex"), {
        flag: "wx",
        mode: 0o600,
      });
    } catch (error) {
      if (error.code !== "EEXIST") throw error;
    }
  }
  localSecret = new TextEncoder().encode(readFileSync(path, "utf8"));
}
let jwks;
export function apiKey(expected) {
  return (req, res, next) => {
    const actual = req.get("X-API-Key") || "";
    if (!expected)
      return next(
        new ApiError(
          503,
          "CONFIGURATION_INCOMPLETE",
          "Clé de service non configurée.",
        ),
      );
    const a = Buffer.from(actual),
      b = Buffer.from(expected);
    if (a.length !== b.length || !timingSafeEqual(a, b))
      return next(new ApiError(401, "CLE_INVALIDE", "Clé de service requise."));
    next();
  };
}
export function auth(role) {
  return async (req, res, next) => {
    try {
      const bearer = req.get("Authorization") || "";
      if (!bearer.startsWith("Bearer "))
        throw new ApiError(401, "NON_CONNECTE", "Connexion requise.");
      let payload;
      if (local) {
        ({ payload } = await jwtVerify(bearer.slice(7), localSecret, {
          issuer: "tiziri-local",
          audience: "tiziri-api",
          algorithms: ["HS256"],
        }));
      } else {
        const tenant = process.env.ENTRA_TENANT_ID,
          audience = process.env.ENTRA_API_AUDIENCE;
        if (!tenant || !audience)
          throw new ApiError(
            503,
            "CONFIGURATION_INCOMPLETE",
            "Entra ID doit être configuré.",
          );
        jwks ||= createRemoteJWKSet(
          new URL(
            `https://login.microsoftonline.com/${tenant}/discovery/v2.0/keys`,
          ),
        );
        ({ payload } = await jwtVerify(bearer.slice(7), jwks, {
          issuer: `https://login.microsoftonline.com/${tenant}/v2.0`,
          audience,
          algorithms: ["RS256"],
        }));
        if (
          payload.tid !== tenant ||
          !payload.scp?.split(" ").includes("access_as_user")
        )
          throw new ApiError(403, "INTERDIT", "Jeton utilisateur requis.");
      }
      if (!uuid(payload.oid) || !Array.isArray(payload.roles) || !payload.exp)
        throw new ApiError(
          401,
          "JETON_INVALIDE",
          "Jeton utilisateur invalide.",
        );
      if (!payload.roles.includes(role))
        throw new ApiError(403, "INTERDIT", "Rôle insuffisant.");
      req.user = payload;
      next();
    } catch (error) {
      next(
        error instanceof ApiError
          ? error
          : new ApiError(401, "JETON_INVALIDE", "Jeton invalide ou expiré."),
      );
    }
  };
}
export function own(record, user) {
  if (!record) throw new ApiError(404, "INTROUVABLE", "Élément introuvable.");
  if (record.clientOid !== user.oid)
    throw new ApiError(
      403,
      "INTERDIT",
      "Cet élément appartient à un autre client.",
    );
  return record;
}
export function createApp(service, repo) {
  const app = express();
  app.disable("x-powered-by");
  app.use(
    cors({
      origin: (process.env.CORS_ORIGIN || "http://localhost:5173").split(","),
      allowedHeaders: [
        "Content-Type",
        "Authorization",
        "X-API-Key",
        "Idempotency-Key",
      ],
    }),
  );
  app.use(express.json({ limit: "100kb" }));
  app.use((req, res, next) => {
    const start = Date.now();
    res.on("finish", () =>
      console.log(
        JSON.stringify({
          service,
          method: req.method,
          status: res.statusCode,
          durationMs: Date.now() - start,
        }),
      ),
    );
    next();
  });
  app.get(
    "/health",
    asyncRoute(async (req, res) => {
      await repo.read();
      res.json({ service, etat: "ok", version: "2.0.0" });
    }),
  );
  if (local && service === "produits") {
    app.post(
      "/api/demo/connexion",
      asyncRoute(async (req, res) => {
        requireValue(
          ["client", "client2", "gestionnaire"].includes(req.body?.compte),
          "Compte de démonstration inconnu.",
        );
        const role =
          req.body.compte === "gestionnaire" ? "gestionnaire" : "client";
        const n = { client: 1, client2: 2, gestionnaire: 3 }[req.body.compte];
        const oid = `20000000-0000-4000-8000-${String(n).padStart(12, "0")}`;
        const token = await new SignJWT({
          oid,
          roles: [role],
          name: req.body.compte,
        })
          .setProtectedHeader({ alg: "HS256" })
          .setIssuer("tiziri-local")
          .setAudience("tiziri-api")
          .setIssuedAt()
          .setExpirationTime("2h")
          .sign(localSecret);
        res.json({ token, nom: req.body.compte, role });
      }),
    );
  }
  return app;
}
export function finish(app, port) {
  app.use((req, res, next) =>
    next(new ApiError(404, "ROUTE_INTROUVABLE", "Route introuvable.")),
  );
  app.use((error, req, res, next) => {
    const status =
      error.status || (error.type === "entity.parse.failed" ? 400 : 500);
    if (status >= 500)
      console.error(
        JSON.stringify({ type: "erreur", code: error.code || "INTERNE" }),
      );
    res
      .status(status)
      .json({
        erreur:
          error.code || (status === 400 ? "JSON_INVALIDE" : "ERREUR_INTERNE"),
        message:
          status >= 500 && !error.status
            ? "Le service ne peut pas traiter la demande."
            : error.message,
      });
  });
  return app.listen(port, process.env.HOST || "0.0.0.0", () =>
    console.log(`API prête sur le port ${port}`),
  );
}
export async function call(
  url,
  path,
  key,
  body,
  method = "POST",
  headers = {},
) {
  try {
    if (!url || !key) throw new Error("config");
    const response = await fetch(`${url}${path}`, {
      method,
      headers: {
        "Content-Type": "application/json",
        "X-API-Key": key,
        ...headers,
      },
      ...(body === undefined ? {} : { body: JSON.stringify(body) }),
      signal: AbortSignal.timeout(5000),
    });
    const data = await response.json();
    if (!response.ok)
      throw new ApiError(
        response.status,
        data.erreur || "SERVICE_DISTANT",
        data.message || "Erreur du service distant.",
      );
    return data;
  } catch (error) {
    if (error instanceof ApiError) throw error;
    throw new ApiError(
      503,
      "SERVICE_INDISPONIBLE",
      "Un service est indisponible. Réessayez avec la même commande.",
    );
  }
}
