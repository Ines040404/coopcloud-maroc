import test from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { randomUUID } from "node:crypto";
import { readFileSync } from "node:fs";

const driver = process.env.SQL_TEST_DRIVER || "sqlite";
const product = JSON.parse(
  readFileSync(new URL("../produits/catalogue.json", import.meta.url)),
)[0];
const id = randomUUID(),
  oid = randomUUID(),
  date = "2026-12-05T12:00:00.000Z";
const payment = {
  id: randomUUID(),
  commandeId: id,
  clientOid: oid,
  montant: 123.45,
  montantCentimes: 12345,
  devise: "MAD",
  mode: "carte_test",
  statut: "accepte",
  creeLe: date,
};
const fixtures = {
  paiement: { paiements: [payment] },
  stock: {
    stocks: [
      { produitId: product.id, nom: product.nom, quantite: 5, seuil: 5 },
    ],
    reservations: [
      {
        commandeId: id,
        statut: "reservee",
        lignes: [{ produitId: product.id, quantite: 2 }],
      },
    ],
    alertes: [
      {
        id: randomUUID(),
        produitId: product.id,
        nom: product.nom,
        quantiteRestante: 5,
        seuil: 5,
        date,
        lue: false,
      },
    ],
  },
  commandes: {
    commandes: [
      {
        id,
        clientOid: oid,
        montant: 240,
        statut: "payee",
        creeLe: date,
        mode: "carte_test",
        paiementId: payment.id,
        demande: [{ produitId: product.id, quantite: 2 }],
        lignes: [
          { produitId: product.id, quantite: 2, nom: product.nom, prix: 120 },
        ],
      },
    ],
  },
  produits: {
    produits: [product],
    cooperative: {
      nom: "Tiziri Argan",
      presentation: "Beauté à sa source",
      histoire: "Coopérative",
      contact: "Démonstration",
    },
  },
};

// Les tests cloud créent et détruisent uniquement des bases temporaires préfixées.
async function databaseFixture() {
  process.env.DB_DRIVER = driver;
  process.env.NODE_ENV = "test";
  const directory = mkdtempSync(join(tmpdir(), "tiziri-sql-"));
  if (driver === "sqlite") {
    process.env.DB_FILE = join(directory, "service.sqlite");
    return async () => rmSync(directory, { recursive: true, force: true });
  }
  const name = `tiziri_test_${randomUUID().replaceAll("-", "")}`;
  let admin;
  if (driver === "postgres") {
    const { default: pg } = await import("pg");
    const url = new URL(process.env.SQL_TEST_ADMIN_URL);
    admin = new pg.Client({ connectionString: url.href });
    await admin.connect();
    await admin.query(`CREATE DATABASE "${name}"`);
    url.pathname = `/${name}`;
    process.env.DATABASE_URL = url.href;
    process.env.DB_SSL = "false";
  } else if (driver === "mysql") {
    const { default: mysql } = await import("mysql2/promise");
    process.env.DB_SSL = "true";
    process.env.DB_SSL_CA = process.env.SQL_TEST_MYSQL_CA;
    admin = await mysql.createConnection({
      host: process.env.DB_HOST,
      port: Number(process.env.DB_PORT),
      user: process.env.DB_USER,
      password: process.env.DB_PASSWORD,
      ssl: {
        ca: readFileSync(process.env.DB_SSL_CA, "utf8"),
        rejectUnauthorized: true,
      },
    });
    await admin.query(`CREATE DATABASE \`${name}\` CHARACTER SET utf8mb4`);
    process.env.DB_NAME = name;
  } else {
    const { default: sql } = await import("mssql");
    admin = await new sql.ConnectionPool({
      server: process.env.DB_HOST,
      port: Number(process.env.DB_PORT),
      user: process.env.DB_USER,
      password: process.env.DB_PASSWORD,
      database: "master",
      options: { encrypt: false, trustServerCertificate: true },
    }).connect();
    await admin.request().query(`CREATE DATABASE [${name}]`);
    process.env.DB_NAME = name;
    process.env.DB_SSL = "false";
    process.env.DB_TRUST_CERT = "true";
  }
  return async () => {
    if (driver === "postgres") {
      await admin.query(`DROP DATABASE "${name}"`);
      await admin.end();
    } else if (driver === "mysql") {
      await admin.query(`DROP DATABASE \`${name}\``);
      await admin.end();
    } else {
      await admin.request().query(`DROP DATABASE [${name}]`);
      await admin.close();
    }
    rmSync(directory, { recursive: true, force: true });
  };
}

for (const [service, fixture] of Object.entries(fixtures)) {
  for (const legacy of [false, true]) {
    test(`${driver} ${service}: ${legacy ? "migration JSON conservée et unique" : "tables, contraintes et rollback"}`, async () => {
      const clean = await databaseFixture();
      const { createRepository } = await import(`../${service}/repository.js`);
      const { openDatabase } = await import(`../${service}/sql-engine.js`);
      const { schema } = await import(`../${service}/schema.js`);
      let repo, inspector;
      try {
        inspector = await openDatabase();
        if (legacy) {
          await inspector.createTable(
            "service_state",
            `id INTEGER PRIMARY KEY, payload ${driver === "mssql" ? "NVARCHAR(MAX)" : "TEXT"} NOT NULL`,
          );
          await inspector.query(
            "INSERT INTO service_state(id,payload) VALUES(1,?)",
            [JSON.stringify(fixture)],
          );
        }
        repo = await createRepository(legacy ? {} : structuredClone(fixture));
        assert.deepEqual(await repo.read(), fixture);
        for (const table of schema.tables) {
          const rows = await inspector.query(
            `SELECT * FROM ${inspector.quote(table.name)}`,
          );
          assert.ok(rows.length > 0, table.name);
          assert.ok(
            !Object.hasOwn(rows[0], "payload"),
            "Pas de document JSON dans les tables métier",
          );
        }
        assert.equal(
          await inspector.hasTable(inspector.query, "service_state"),
          legacy,
        );
        await assert.rejects(
          repo.transaction((s) => {
            if (service === "stock") s.stocks[0].quantite = 0;
            else if (service === "paiement") s.paiements[0].statut = "refuse";
            else if (service === "commandes") s.commandes[0].statut = "livree";
            else s.produits[0].nom = "Modification annulée";
            throw new Error("rollback demandé");
          }),
          /rollback demandé/,
        );
        assert.deepEqual(await repo.read(), fixture);
        await assert.rejects(
          repo.transaction((s) => {
            if (service === "stock")
              s.reservations[0].lignes[0].produitId = randomUUID();
            else if (service === "paiement")
              s.paiements.push({ ...s.paiements[0], id: randomUUID() });
            else if (service === "commandes")
              s.commandes[0].lignes[0].quantite = -1;
            else s.produits[0].prix = -1;
          }),
        );
        assert.deepEqual(
          await repo.read(),
          fixture,
          "La contrainte doit annuler toute la transaction",
        );
        await repo.transaction((s) => {
          if (service === "stock") {
            s.stocks[0].quantite = 4;
            s.alertes[0].lue = true;
            s.reservations[0].statut = "confirmee";
          } else if (service === "paiement") s.paiements[0].statut = "refuse";
          else if (service === "commandes") s.commandes[0].statut = "livree";
          else {
            s.produits[0].actif = false;
            s.cooperative.contact = "Nouveau contact";
          }
        });
        const updated = await repo.read();
        await repo.close();
        repo = undefined;
        if (legacy)
          await inspector.query(
            "UPDATE service_state SET payload=? WHERE id=1",
            ["JSON volontairement périmé"],
          );
        repo = await createRepository({});
        assert.deepEqual(
          await repo.read(),
          updated,
          "Le redémarrage ne doit ni réimporter le JSON ni réinitialiser les données",
        );
        if (service === "stock") {
          const other = await createRepository({});
          try {
            // Deux connexions PostgreSQL/MySQL/SQL Server, pour vérifier le verrou inter-instances.
            const concurrent = driver === "sqlite" ? repo : other;
            await Promise.all(
              [repo, concurrent].map((r) =>
                r.transaction((s) => {
                  s.stocks[0].quantite -= 1;
                }),
              ),
            );
            assert.equal((await repo.read()).stocks[0].quantite, 2);
          } finally {
            await other.close();
          }
        }
      } finally {
        await repo?.close();
        await inspector?.close();
        await clean();
      }
    });
  }
}
