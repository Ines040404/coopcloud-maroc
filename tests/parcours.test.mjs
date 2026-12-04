import test, { before, after } from "node:test";
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { mkdtempSync, rmSync } from "node:fs";
import { resolve } from "node:path";
import { randomUUID } from "node:crypto";

const root = resolve(import.meta.dirname, "..");
const data = mkdtempSync(resolve(root, ".data-test-"));
const services = ["paiement", "stock", "produits", "commandes"];
const ports = {
  paiement: 13601,
  stock: 13602,
  produits: 13603,
  commandes: 13604,
};
const children = new Map();
let logs = "";
const key = randomUUID();
const environment = {
  ...process.env,
  NODE_ENV: "test",
  AUTH_MODE: "local",
  HOST: "127.0.0.1",
  DB_DRIVER: "sqlite",
  LOCAL_AUTH_KEY_FILE: resolve(data, "auth.key"),
  COMMANDES_API_KEY: key,
  SERVICE_API_KEY: key,
  CORS_ORIGIN: "http://localhost:5173",
  PRODUITS_URL: "http://127.0.0.1:13603",
  STOCK_URL: "http://127.0.0.1:13602",
  PAIEMENT_URL: "http://127.0.0.1:13601",
};
async function request(
  service,
  path,
  { token, body, key: apiKey, headers = {}, method = "GET" } = {},
) {
  const response = await fetch(`http://127.0.0.1:${ports[service]}${path}`, {
    method,
    headers: {
      "Content-Type": "application/json",
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
      ...(apiKey ? { "X-API-Key": apiKey } : {}),
      ...headers,
    },
    ...(body === undefined ? {} : { body: JSON.stringify(body) }),
  });
  return {
    status: response.status,
    body: response.status === 204 ? null : await response.json(),
  };
}
async function start(service) {
  const child = spawn(process.execPath, ["server.js"], {
    cwd: resolve(root, service),
    env: {
      ...environment,
      PORT: String(ports[service]),
      DB_FILE: resolve(data, `${service}.sqlite`),
    },
    stdio: ["ignore", "pipe", "pipe"],
  });
  children.set(service, child);
  child.stdout.on("data", (b) => {
    logs += b.toString();
  });
  child.stderr.on("data", (b) => {
    logs += b.toString();
  });
  for (let i = 0; i < 100; i++) {
    try {
      if ((await request(service, "/health")).status === 200) return;
    } catch {}
    if (child.exitCode !== null) throw new Error(logs);
    await new Promise((r) => setTimeout(r, 100));
  }
  throw new Error(`Démarrage échoué: ${logs}`);
}
async function stop(service) {
  const child = children.get(service);
  if (!child || child.exitCode !== null) return;
  await new Promise((resolve) => {
    child.once("exit", resolve);
    child.kill();
  });
}
let client, client2, manager;
before(async () => {
  for (const s of services) await start(s);
  client = (
    await request("produits", "/api/demo/connexion", {
      method: "POST",
      body: { compte: "client" },
    })
  ).body.token;
  client2 = (
    await request("produits", "/api/demo/connexion", {
      method: "POST",
      body: { compte: "client2" },
    })
  ).body.token;
  manager = (
    await request("produits", "/api/demo/connexion", {
      method: "POST",
      body: { compte: "gestionnaire" },
    })
  ).body.token;
});
after(async () => {
  for (const s of services) await stop(s);
  rmSync(data, { recursive: true, force: true });
});
const oid = "20000000-0000-4000-8000-000000000001";
const product = "10000000-0000-4000-8000-000000000001";
const payment = (commandeId, mode = "carte_test", montant = 150) => ({
  commandeId,
  clientOid: oid,
  montant,
  mode,
});
async function payDirect(id, body = payment(id)) {
  return request("paiement", "/api/paiements", {
    method: "POST",
    key,
    headers: { "Idempotency-Key": id },
    body,
  });
}

test("catalogue de 15 produits et présentation unique", async () => {
  const result = await request("produits", "/api/produits");
  assert.equal(result.status, 200);
  assert.equal(result.body.length, 15);
  assert.equal(
    (await request("produits", "/api/cooperative")).body.nom,
    "Tiziri Argan",
  );
});
test("création protégée, validation, format uniforme", async () => {
  const id = randomUUID();
  assert.equal(
    (
      await request("paiement", "/api/paiements", {
        method: "POST",
        body: payment(id),
      })
    ).status,
    401,
  );
  for (const body of [
    payment(id, "inconnu"),
    payment(id, "carte_test", 0),
    payment(id, "carte_test", 1.234),
    payment(id, "carte_test", 1.00000001),
    { ...payment(id), cooperativeId: "interdit" },
  ]) {
    const result = await payDirect(id, body);
    assert.equal(result.status, 400);
    assert.ok(result.body.erreur);
    assert.ok(result.body.message);
  }
});
test("idempotence concurrente, conflit, contrôle propriétaire et reçu", async () => {
  const id = randomUUID();
  const results = await Promise.all(
    Array.from({ length: 8 }, () => payDirect(id)),
  );
  assert.equal(results.filter((r) => r.status === 201).length, 1);
  assert.equal(new Set(results.map((r) => r.body.id)).size, 1);
  assert.equal(
    (await payDirect(id, payment(id, "carte_test", 200))).status,
    409,
  );
  const p = results[0].body;
  assert.equal(
    (await request("paiement", `/api/paiements/${p.id}`)).status,
    401,
  );
  assert.equal(
    (await request("paiement", `/api/paiements/${p.id}`, { token: client2 }))
      .status,
    403,
  );
  assert.equal(
    (
      await request("paiement", `/api/paiements/${p.id}/recu`, {
        token: client2,
      })
    ).status,
    403,
  );
  const receipt = await request("paiement", `/api/paiements/${p.id}/recu`, {
    token: client,
  });
  assert.equal(receipt.status, 200);
  assert.equal(receipt.body.montant, 150);
  assert.equal(
    (await request("paiement", "/api/paiements/inconnu", { token: client }))
      .status,
    404,
  );
  assert.equal(
    (await request("paiement", "/api/paiements/mes", { token: manager }))
      .status,
    403,
  );
});
test("le paiement reçoit uniquement le scénario et refuse les coordonnées de carte", async () => {
  const body = {
    mode: "carte_test",
    numeroCarte: "4242424242424242",
    cryptogramme: "123",
  };
  const result = await request(
    "commandes",
    `/api/commandes/${randomUUID()}/payer`,
    { method: "POST", token: client, body },
  );
  assert.equal(result.status, 400);
  const id = randomUUID();
  assert.equal(
    (await payDirect(id, { ...payment(id), numeroCarte: "4242424242424242" }))
      .status,
    400,
  );
});
test("refus 402 rejouable et persistance après redémarrage", async () => {
  const id = randomUUID();
  const first = await payDirect(id, payment(id, "carte_refusee_test"));
  assert.equal(first.status, 402);
  await stop("paiement");
  await start("paiement");
  const second = await payDirect(id, payment(id, "carte_refusee_test"));
  assert.equal(second.status, 402);
  assert.equal(first.body.paiement.id, second.body.paiement.id);
});
test("achat complet, alerte stock locale et suivi gestionnaire", async () => {
  const id = randomUUID();
  const order = await request("commandes", "/api/commandes", {
    method: "POST",
    token: client,
    headers: { "Idempotency-Key": id },
    body: { lignes: [{ produitId: product, quantite: 2 }] },
  });
  assert.equal(order.status, 201);
  assert.equal(order.body.montant, 240);
  const paid = await request("commandes", `/api/commandes/${id}/payer`, {
    method: "POST",
    token: client,
    body: { mode: "carte_test" },
  });
  assert.equal(paid.status, 200);
  assert.equal(paid.body.statut, "payee");
  assert.equal(
    (await request("stock", `/api/stock/${product}`)).body.quantite,
    5,
  );
  assert.ok(
    (
      await request("stock", "/api/stock/alertes", { token: manager })
    ).body.some((a) => a.produitId === product && !a.lue),
  );
  assert.equal(
    (await request("commandes", `/api/commandes/${id}`, { token: client2 }))
      .status,
    403,
  );
  assert.equal(
    (
      await request("commandes", `/api/commandes/${id}/payer`, {
        method: "POST",
        token: client,
        body: { mode: "carte_test" },
      })
    ).body.statut,
    "payee",
  );
  assert.equal(
    (await request("stock", `/api/stock/${product}`)).body.quantite,
    5,
  );
  assert.equal(
    (
      await request("commandes", `/api/commandes/${id}/statut`, {
        method: "PATCH",
        token: manager,
        body: { statut: "en_preparation" },
      })
    ).status,
    200,
  );
});
test("stock insuffisant concurrent et libération une seule fois", async () => {
  const ids = [randomUUID(), randomUUID()];
  const results = await Promise.all(
    ids.map((commandeId) =>
      request("stock", "/api/stock/reserver", {
        method: "POST",
        key,
        body: { commandeId, lignes: [{ produitId: product, quantite: 4 }] },
      }),
    ),
  );
  assert.deepEqual(results.map((r) => r.status).sort(), [200, 409]);
  const accepted = ids[results.findIndex((r) => r.status === 200)];
  for (let i = 0; i < 2; i++)
    assert.equal(
      (
        await request("stock", "/api/stock/liberer", {
          method: "POST",
          key,
          body: { commandeId: accepted },
        })
      ).status,
      200,
    );
  assert.equal(
    (await request("stock", `/api/stock/${product}`)).body.quantite,
    5,
  );
});
test("paiement refusé libère le stock, même au rejeu", async () => {
  const id = randomUUID();
  await request("commandes", "/api/commandes", {
    method: "POST",
    token: client,
    headers: { "Idempotency-Key": id },
    body: { lignes: [{ produitId: product, quantite: 1 }] },
  });
  for (let i = 0; i < 2; i++)
    assert.equal(
      (
        await request("commandes", `/api/commandes/${id}/payer`, {
          method: "POST",
          token: client,
          body: { mode: "carte_refusee_test" },
        })
      ).status,
      402,
    );
  assert.equal(
    (await request("stock", `/api/stock/${product}`)).body.quantite,
    5,
  );
});
test("panne Stock, reprise de la même commande sans doublon", async () => {
  const id = randomUUID(),
    body = { lignes: [{ produitId: product, quantite: 1 }] };
  await stop("stock");
  assert.equal(
    (
      await request("commandes", "/api/commandes", {
        method: "POST",
        token: client,
        headers: { "Idempotency-Key": id },
        body,
      })
    ).status,
    503,
  );
  assert.equal((await request("produits", "/api/produits")).status, 200);
  await start("stock");
  for (let i = 0; i < 2; i++)
    assert.equal(
      (
        await request("commandes", "/api/commandes", {
          method: "POST",
          token: client,
          headers: { "Idempotency-Key": id },
          body,
        })
      ).status,
      201,
    );
  assert.equal(
    (await request("stock", `/api/stock/${product}`)).body.quantite,
    4,
  );
});
test("mutation du catalogue réservée au gestionnaire", async () => {
  const list = (await request("produits", "/api/produits")).body;
  const body = { ...list[0], nom: "Soin de test" };
  assert.equal(
    (
      await request("produits", "/api/produits", {
        method: "POST",
        token: client,
        body,
      })
    ).status,
    403,
  );
  const created = await request("produits", "/api/produits", {
    method: "POST",
    token: manager,
    body,
  });
  assert.equal(created.status, 201);
  assert.equal(
    (
      await request("produits", `/api/produits/${created.body.id}/desactiver`, {
        method: "PATCH",
        token: manager,
      })
    ).status,
    204,
  );
  assert.equal(
    (await request("produits", `/api/produits/${created.body.id}`)).status,
    404,
  );
});
