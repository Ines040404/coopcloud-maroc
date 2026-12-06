import { spawnSync } from "node:child_process";
import { randomBytes } from "node:crypto";
import { resolve } from "node:path";
import { mkdtempSync, writeFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
const root = resolve(import.meta.dirname, "..");
const driver = process.argv[2];
const configs = {
  postgres: {
    image: "postgres:16.6-alpine",
    port: 5432,
    env: ["POSTGRES_USER=verify", "POSTGRES_DB=postgres"],
    passwordKey: "POSTGRES_PASSWORD",
    user: "verify",
  },
  mysql: {
    image: "mysql:8.4",
    port: 3306,
    env: [],
    passwordKey: "MYSQL_ROOT_PASSWORD",
    user: "root",
  },
  mssql: {
    image: "mcr.microsoft.com/mssql/server:2022-latest",
    port: 1433,
    env: ["ACCEPT_EULA=Y", "MSSQL_PID=Developer"],
    passwordKey: "MSSQL_SA_PASSWORD",
    user: "sa",
  },
};
const c = configs[driver];
if (!c) throw Error("Moteur inconnu");
const token = randomBytes(8).toString("hex"),
  password = `Tiziri_Test_${token}!`,
  name = `tiziri-sql-verify-${driver}-${token}`;
function docker(args) {
  const r = spawnSync("docker", args, { encoding: "utf8", timeout: 300000 });
  if (r.status !== 0) throw Error(r.stderr || r.stdout);
  return r.stdout.trim();
}
const env = {
  ...process.env,
  SQL_TEST_DRIVER: driver,
  DB_HOST: "127.0.0.1",
  DB_USER: c.user,
  DB_PASSWORD: password,
  DB_SSL: "false",
  DB_TRUST_CERT: "true",
};
const certDir = mkdtempSync(resolve(tmpdir(), "tiziri-sql-cert-"));
env.SQL_TEST_MYSQL_CA = resolve(certDir, "ca.pem");
let started = false;
try {
  console.log(
    `Démarrage du moteur ${driver} dans un conteneur temporaire isolé...`,
  );
  docker([
    "run",
    "-d",
    "--rm",
    "--name",
    name,
    "-p",
    `127.0.0.1::${c.port}`,
    ...c.env.flatMap((v) => ["-e", v]),
    "-e",
    `${c.passwordKey}=${password}`,
    c.image,
  ]);
  started = true;
  const mapping = docker(["port", name, `${c.port}/tcp`]);
  env.DB_PORT = mapping.split(":").at(-1);
  env.SQL_TEST_ADMIN_URL = `postgresql://verify:${encodeURIComponent(password)}@127.0.0.1:${env.DB_PORT}/postgres`;
  let ready = false,
    last = "";
  const { createRequire } = await import("node:module");
  const require = createRequire(resolve(root, "package.json"));
  for (let i = 0; i < 120; i++) {
    try {
      if (driver === "postgres") {
        const pg = require("pg");
        const conn = new pg.Client({
          connectionString: env.SQL_TEST_ADMIN_URL,
        });
        try {
          await conn.connect();
          await conn.query("SELECT 1");
        } finally {
          await conn.end();
        }
      } else if (driver === "mysql") {
        const mysql = require("mysql2/promise");
        const ca = docker(["exec", name, "cat", "/var/lib/mysql/ca.pem"]);
        writeFileSync(env.SQL_TEST_MYSQL_CA, ca);
        const conn = await mysql.createConnection({
          host: env.DB_HOST,
          port: Number(env.DB_PORT),
          user: env.DB_USER,
          password,
          ssl: { ca, rejectUnauthorized: true },
        });
        await conn.end();
      } else {
        const sql = require("mssql");
        const conn = await new sql.ConnectionPool({
          server: env.DB_HOST,
          port: Number(env.DB_PORT),
          user: env.DB_USER,
          password,
          database: "master",
          connectionTimeout: 2000,
          options: { encrypt: false, trustServerCertificate: true },
        }).connect();
        await conn.close();
      }
      ready = true;
      break;
    } catch (e) {
      last = e.message;
      await new Promise((r) => setTimeout(r, 1000));
    }
  }
  if (!ready)
    throw Error(
      `Base non prête : ${last}\n${docker(["logs", "--tail", "30", name])}`,
    );
  console.log(
    `${driver} prêt : vérification des tables et migrations des quatre services.`,
  );
  const result = spawnSync(
    process.execPath,
    ["--test", "--test-concurrency=1", "tests/relational.test.mjs"],
    { cwd: root, env, stdio: "inherit" },
  );
  if (result.status !== 0) process.exitCode = 1;
} finally {
  if (started) {
    docker(["stop", name]);
    console.log(`Conteneur temporaire ${driver} supprimé.`);
  }
  rmSync(certDir, { recursive: true, force: true });
}
