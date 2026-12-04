// Stockage transactionnel d'un agrégat de démonstration par service.
// Tous les accès aux données passent ici. Le verrou SQL sérialise les mutations.
import { mkdirSync } from "node:fs";
import { dirname } from "node:path";
export async function createRepository(initial) {
  const driver = process.env.DB_DRIVER || "sqlite";
  let db, pool;
  const encode = (data) => JSON.stringify(data);
  const decode = (value) => JSON.parse(value);
  if (driver === "sqlite") {
    if (process.env.NODE_ENV === "production")
      throw new Error("Utiliser le moteur cloud en production.");
    const { DatabaseSync } = await import("node:sqlite");
    const file = process.env.DB_FILE || ".data/service.sqlite";
    mkdirSync(dirname(file), { recursive: true });
    db = new DatabaseSync(file);
    db.exec(
      "PRAGMA journal_mode=WAL; PRAGMA busy_timeout=5000; CREATE TABLE IF NOT EXISTS service_state (id INTEGER PRIMARY KEY, payload TEXT NOT NULL)",
    );
    db.prepare(
      "INSERT OR IGNORE INTO service_state(id,payload) VALUES(1,?)",
    ).run(encode(initial));
  } else if (driver === "postgres") {
    const { default: pg } = await import("pg");
    pool = new pg.Pool({
      connectionString: process.env.DATABASE_URL,
      ssl: process.env.DB_SSL === "true" ? { rejectUnauthorized: true } : false,
    });
    await pool.query(
      "CREATE TABLE IF NOT EXISTS service_state(id INTEGER PRIMARY KEY,payload TEXT NOT NULL)",
    );
    await pool.query(
      "INSERT INTO service_state(id,payload) VALUES(1,$1) ON CONFLICT(id) DO NOTHING",
      [encode(initial)],
    );
  } else if (driver === "mysql") {
    const { default: mysql } = await import("mysql2/promise");
    pool = mysql.createPool({
      host: process.env.DB_HOST,
      port: Number(process.env.DB_PORT || 3306),
      user: process.env.DB_USER,
      password: process.env.DB_PASSWORD,
      database: process.env.DB_NAME,
      ssl: process.env.DB_SSL === "true" ? {} : undefined,
      connectionLimit: 5,
    });
    await pool.query(
      "CREATE TABLE IF NOT EXISTS service_state(id INTEGER PRIMARY KEY,payload LONGTEXT NOT NULL)",
    );
    await pool.execute(
      "INSERT IGNORE INTO service_state(id,payload) VALUES(1,?)",
      [encode(initial)],
    );
  } else if (driver === "mssql") {
    const { default: sql } = await import("mssql");
    pool = await new sql.ConnectionPool({
      server: process.env.DB_HOST,
      port: Number(process.env.DB_PORT || 1433),
      user: process.env.DB_USER,
      password: process.env.DB_PASSWORD,
      database: process.env.DB_NAME,
      options: {
        encrypt: process.env.DB_SSL !== "false",
        trustServerCertificate: false,
      },
    }).connect();
    await pool
      .request()
      .query(
        "IF OBJECT_ID('service_state','U') IS NULL CREATE TABLE service_state(id INT PRIMARY KEY,payload NVARCHAR(MAX) NOT NULL)",
      );
    await pool
      .request()
      .input("payload", sql.NVarChar(sql.MAX), encode(initial))
      .query(
        "IF NOT EXISTS(SELECT id FROM service_state WHERE id=1) INSERT INTO service_state(id,payload) VALUES(1,@payload)",
      );
  } else throw new Error("DB_DRIVER inconnu.");

  async function transaction(fn) {
    if (driver === "sqlite") {
      db.exec("BEGIN IMMEDIATE");
      try {
        const state = decode(
          db.prepare("SELECT payload FROM service_state WHERE id=1").get()
            .payload,
        );
        const result = fn(state);
        if (result instanceof Promise)
          throw new Error("Une mutation doit être synchrone.");
        db.prepare("UPDATE service_state SET payload=? WHERE id=1").run(
          encode(state),
        );
        db.exec("COMMIT");
        return result;
      } catch (error) {
        db.exec("ROLLBACK");
        throw error;
      }
    }
    if (driver === "postgres") {
      const client = await pool.connect();
      try {
        await client.query("BEGIN");
        const { rows } = await client.query(
          "SELECT payload FROM service_state WHERE id=1 FOR UPDATE",
        );
        const state = decode(rows[0].payload),
          result = fn(state);
        await client.query("UPDATE service_state SET payload=$1 WHERE id=1", [
          encode(state),
        ]);
        await client.query("COMMIT");
        return result;
      } catch (error) {
        await client.query("ROLLBACK");
        throw error;
      } finally {
        client.release();
      }
    }
    if (driver === "mysql") {
      const client = await pool.getConnection();
      try {
        await client.beginTransaction();
        const [rows] = await client.query(
          "SELECT payload FROM service_state WHERE id=1 FOR UPDATE",
        );
        const state = decode(rows[0].payload),
          result = fn(state);
        await client.execute("UPDATE service_state SET payload=? WHERE id=1", [
          encode(state),
        ]);
        await client.commit();
        return result;
      } catch (error) {
        await client.rollback();
        throw error;
      } finally {
        client.release();
      }
    }
    const { default: sql } = await import("mssql");
    const tx = new sql.Transaction(pool);
    await tx.begin(sql.ISOLATION_LEVEL.SERIALIZABLE);
    try {
      const { recordset } = await new sql.Request(tx).query(
        "SELECT payload FROM service_state WITH (UPDLOCK,HOLDLOCK) WHERE id=1",
      );
      const state = decode(recordset[0].payload),
        result = fn(state);
      await new sql.Request(tx)
        .input("payload", sql.NVarChar(sql.MAX), encode(state))
        .query("UPDATE service_state SET payload=@payload WHERE id=1");
      await tx.commit();
      return result;
    } catch (error) {
      await tx.rollback();
      throw error;
    }
  }
  async function read() {
    if (driver === "sqlite")
      return decode(
        db.prepare("SELECT payload FROM service_state WHERE id=1").get()
          .payload,
      );
    if (driver === "postgres")
      return decode(
        (await pool.query("SELECT payload FROM service_state WHERE id=1"))
          .rows[0].payload,
      );
    if (driver === "mysql")
      return decode(
        (await pool.query("SELECT payload FROM service_state WHERE id=1"))[0][0]
          .payload,
      );
    return decode(
      (
        await pool
          .request()
          .query("SELECT payload FROM service_state WHERE id=1")
      ).recordset[0].payload,
    );
  }
  return { read, transaction };
}
