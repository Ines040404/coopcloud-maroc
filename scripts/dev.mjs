import { spawn } from "node:child_process";
import { mkdirSync, existsSync, writeFileSync, readFileSync } from "node:fs";
import { resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { randomBytes } from "node:crypto";
const root = fileURLToPath(new URL("../", import.meta.url));
const data = resolve(root, ".data");
mkdirSync(data, { recursive: true });
const secretFile = resolve(data, "local-auth.key");
if (!existsSync(secretFile))
  writeFileSync(secretFile, randomBytes(48).toString("hex"), { mode: 0o600 });
const keyFile = resolve(data, "service.key");
if (!existsSync(keyFile))
  writeFileSync(keyFile, randomBytes(32).toString("hex"), { mode: 0o600 });
const key = readFileSync(keyFile, "utf8");
const env = {
  ...process.env,
  NODE_ENV: "development",
  AUTH_MODE: "local",
  DB_DRIVER: "sqlite",
  HOST: "127.0.0.1",
  LOCAL_AUTH_KEY_FILE: secretFile,
  CORS_ORIGIN: "http://localhost:5173",
  COMMANDES_API_KEY: key,
  SERVICE_API_KEY: key,
  PRODUITS_URL: "http://127.0.0.1:3003",
  STOCK_URL: "http://127.0.0.1:3002",
  PAIEMENT_URL: "http://127.0.0.1:3001",
};
const children = [];
let stopping = false;
function stop(code = 0) {
  if (stopping) return;
  stopping = true;
  for (const child of children) child.kill();
  process.exitCode = code;
}
for (const [name, port] of [
  ["paiement", 3001],
  ["stock", 3002],
  ["produits", 3003],
  ["commandes", 3004],
]) {
  const child = spawn(process.execPath, ["server.js"], {
    cwd: resolve(root, name),
    env: {
      ...env,
      PORT: String(port),
      DB_FILE: resolve(data, `${name}.sqlite`),
    },
    stdio: "inherit",
  });
  children.push(child);
  child.on("exit", (code) => {
    if (!stopping) {
      console.error(
        `${name} arrêté (${code}). Vérifiez les ports 3001 à 3004.`,
      );
      stop(1);
    }
  });
}
const front = spawn(
  process.execPath,
  [resolve(root, "node_modules/vite/bin/vite.js"), "--host", "127.0.0.1"],
  {
    cwd: resolve(root, "front"),
    env: { ...process.env, VITE_AUTH_MODE: "local" },
    stdio: "inherit",
  },
);
children.push(front);
front.on("exit", () => stop());
process.on("SIGINT", () => stop());
process.on("SIGTERM", () => stop());
console.log(
  "Démo locale sur http://localhost:5173 — comptes client, client2 et gestionnaire.",
);
