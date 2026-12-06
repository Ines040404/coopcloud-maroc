// Moteur relationnel partagé (copié dans chaque service pour un déploiement autonome).
import { mkdirSync, readFileSync } from "node:fs";
import { dirname } from "node:path";

export async function openDatabase() {
  const driver = process.env.DB_DRIVER || "sqlite";
  let db, pool, sql;
  const quote = (name) => (driver === "mysql" ? `\`${name}\`` : `"${name}"`);
  if (driver === "sqlite") {
    if (process.env.NODE_ENV === "production")
      throw new Error("SQLite interdit en production.");
    const { DatabaseSync } = await import("node:sqlite");
    const file = process.env.DB_FILE || ".data/service.sqlite";
    mkdirSync(dirname(file), { recursive: true });
    db = new DatabaseSync(file);
    db.exec(
      "PRAGMA foreign_keys=ON; PRAGMA journal_mode=WAL; PRAGMA busy_timeout=5000",
    );
  } else if (driver === "postgres") {
    const { default: pg } = await import("pg");
    pool = new pg.Pool({
      connectionString: process.env.DATABASE_URL,
      ssl:
        process.env.DB_SSL === "true"
          ? {
              rejectUnauthorized: true,
              ...(process.env.DB_SSL_CA
                ? { ca: readFileSync(process.env.DB_SSL_CA, "utf8") }
                : {}),
            }
          : false,
    });
  } else if (driver === "mysql") {
    const { default: mysql } = await import("mysql2/promise");
    pool = mysql.createPool({
      host: process.env.DB_HOST,
      port: Number(process.env.DB_PORT || 3306),
      user: process.env.DB_USER,
      password: process.env.DB_PASSWORD,
      database: process.env.DB_NAME,
      ssl:
        process.env.DB_SSL === "true"
          ? {
              rejectUnauthorized: true,
              ...(process.env.DB_SSL_CA
                ? { ca: readFileSync(process.env.DB_SSL_CA, "utf8") }
                : {}),
            }
          : undefined,
      connectionLimit: 5,
      charset: "utf8mb4",
    });
  } else if (driver === "mssql") {
    ({ default: sql } = await import("mssql"));
    pool = await new sql.ConnectionPool({
      server: process.env.DB_HOST,
      port: Number(process.env.DB_PORT || 1433),
      user: process.env.DB_USER,
      password: process.env.DB_PASSWORD,
      database: process.env.DB_NAME,
      options: {
        encrypt: process.env.DB_SSL !== "false",
        trustServerCertificate: process.env.DB_TRUST_CERT === "true",
      },
    }).connect();
  } else throw new Error("DB_DRIVER inconnu.");

  const queryOn =
    (connection) =>
    async (text, params = []) => {
      if (driver === "sqlite") {
        const stmt = db.prepare(text);
        return /^\s*(SELECT|PRAGMA|WITH)\b/i.test(text)
          ? stmt.all(...params)
          : (stmt.run(...params), []);
      }
      let index = 0;
      if (driver === "postgres")
        return (
          await connection.query(
            text.replace(/\?/g, () => `$${++index}`),
            params,
          )
        ).rows;
      if (driver === "mysql")
        return (await connection.execute(text, params))[0];
      const request = new sql.Request(connection);
      params.forEach((value, i) => {
        if (typeof value === "number")
          request.input(`p${i + 1}`, sql.Decimal(18, 2), value);
        else request.input(`p${i + 1}`, sql.NVarChar(sql.MAX), value);
      });
      return (
        (await request.query(text.replace(/\?/g, () => `@p${++index}`)))
          .recordset || []
      );
    };
  const query = queryOn(pool);
  // Sérialiser les accès SQLite avant BEGIN : les callbacks d'E/S sont asynchrones.
  let pending = Promise.resolve();
  async function transaction(fn) {
    const run = async () => {
      let connection,
        tx,
        begun = false;
      try {
        if (driver === "sqlite") db.exec("BEGIN IMMEDIATE");
        else if (driver === "postgres") {
          connection = await pool.connect();
          await connection.query("BEGIN");
        } else if (driver === "mysql") {
          connection = await pool.getConnection();
          await connection.beginTransaction();
        } else {
          tx = new sql.Transaction(pool);
          await tx.begin(sql.ISOLATION_LEVEL.SERIALIZABLE);
        }
        begun = true;
        const q = queryOn(tx || connection || pool);
        if (driver === "postgres")
          await q("SELECT pg_advisory_xact_lock(7864021)");
        if (driver === "mysql")
          await q("SELECT id FROM repository_meta WHERE id=1 FOR UPDATE");
        if (driver === "mssql")
          await q(
            "DECLARE @result int; EXEC @result=sys.sp_getapplock @Resource='coopcloud.repository', @LockMode='Exclusive', @LockOwner='Transaction', @LockTimeout=15000; IF @result<0 THROW 51000, 'Verrou SQL indisponible', 1;",
          );
        const result = await fn(q);
        if (driver === "sqlite") db.exec("COMMIT");
        else if (driver === "postgres") await connection.query("COMMIT");
        else if (driver === "mysql") await connection.commit();
        else await tx.commit();
        return result;
      } catch (error) {
        if (begun) {
          try {
            if (driver === "sqlite") db.exec("ROLLBACK");
            else if (driver === "postgres") await connection.query("ROLLBACK");
            else if (driver === "mysql") await connection.rollback();
            else await tx.rollback();
          } catch {
            /* Conserver l'erreur originale. */
          }
        }
        throw error;
      } finally {
        if (connection) connection.release();
      }
    };
    if (driver !== "sqlite") return run();
    const result = pending.then(run);
    pending = result.catch(() => {});
    return result;
  }
  async function hasTable(q, name) {
    const rows =
      driver === "sqlite"
        ? await q(
            "SELECT name FROM sqlite_master WHERE type='table' AND name=?",
            [name],
          )
        : driver === "postgres"
          ? await q(
              "SELECT table_name FROM information_schema.tables WHERE table_schema=current_schema() AND table_name=?",
              [name],
            )
          : driver === "mysql"
            ? await q(
                "SELECT table_name FROM information_schema.tables WHERE table_schema=DATABASE() AND table_name=?",
                [name],
              )
            : await q(
                "SELECT name FROM sys.tables WHERE schema_id=SCHEMA_ID('dbo') AND name=?",
                [name],
              );
    return rows.length > 0;
  }
  async function createTable(name, body) {
    const text =
      driver === "mssql"
        ? `IF OBJECT_ID(N'dbo.${name}',N'U') IS NULL CREATE TABLE ${quote(name)} (${body})`
        : `CREATE TABLE IF NOT EXISTS ${quote(name)} (${body})${driver === "mysql" ? " ENGINE=InnoDB" : ""}`;
    await query(text);
  }
  async function close() {
    if (db) db.close();
    else if (driver === "mssql") await pool.close();
    else await pool.end();
  }
  return { driver, quote, query, transaction, hasTable, createTable, close };
}

export async function createRelationalRepository(initial, schema) {
  const db = await openDatabase();
  const { quote: Q } = db;
  try {
    // DDL hors transaction métier : MySQL effectue un commit implicite pour CREATE TABLE.
    await db.createTable(
      "repository_meta",
      "id INTEGER PRIMARY KEY, version INTEGER NOT NULL CHECK(version >= 0)",
    );
    for (const table of schema.tables) {
      const body = table.ddl.replace(/TEXT\((\d+)\)/g, (_, n) =>
        db.driver === "mssql" ? `NVARCHAR(${n})` : `VARCHAR(${n})`,
      );
      await db.createTable(table.name, body);
    }
    if (db.driver === "sqlite")
      await db.query(
        "INSERT OR IGNORE INTO repository_meta(id,version) VALUES(1,0)",
      );
    else if (db.driver === "postgres")
      await db.query(
        "INSERT INTO repository_meta(id,version) VALUES(1,0) ON CONFLICT(id) DO NOTHING",
      );
    else if (db.driver === "mysql")
      await db.query(
        "INSERT IGNORE INTO repository_meta(id,version) VALUES(1,0)",
      );
    else
      await db.transaction(async (q) => {
        if (!(await q("SELECT id FROM repository_meta WHERE id=1")).length)
          await q("INSERT INTO repository_meta(id,version) VALUES(1,0)");
      });

    async function load(q) {
      const rows = {};
      for (const table of schema.tables)
        rows[table.name] = await q(
          `SELECT * FROM ${Q(table.name)} ORDER BY ${table.keys.map(Q).join(",")}`,
        );
      return rows;
    }
    const rowKey = (table, row) =>
      JSON.stringify(table.keys.map((key) => row[key]));
    async function save(q, previous, next) {
      // Suppressions enfants avant parents ; insertions parents avant enfants.
      for (const table of [...schema.tables].reverse()) {
        const after = new Map(
          next[table.name].map((r) => [rowKey(table, r), r]),
        );
        for (const row of previous[table.name])
          if (!after.has(rowKey(table, row)))
            await q(
              `DELETE FROM ${Q(table.name)} WHERE ${table.keys.map((k) => `${Q(k)}=?`).join(" AND ")}`,
              table.keys.map((k) => row[k]),
            );
      }
      for (const table of schema.tables) {
        const before = new Map(
          previous[table.name].map((r) => [rowKey(table, r), r]),
        );
        for (const row of next[table.name]) {
          const old = before.get(rowKey(table, row));
          const columns = Object.keys(row);
          if (!old)
            await q(
              `INSERT INTO ${Q(table.name)} (${columns.map(Q).join(",")}) VALUES (${columns.map(() => "?").join(",")})`,
              columns.map((k) => row[k]),
            );
          else if (columns.some((k) => String(row[k]) !== String(old[k]))) {
            const values = columns.filter((k) => !table.keys.includes(k));
            await q(
              `UPDATE ${Q(table.name)} SET ${values.map((k) => `${Q(k)}=?`).join(",")} WHERE ${table.keys.map((k) => `${Q(k)}=?`).join(" AND ")}`,
              [...values.map((k) => row[k]), ...table.keys.map((k) => row[k])],
            );
          }
        }
      }
    }
    await db.transaction(async (q) => {
      const version = Number(
        (await q("SELECT version FROM repository_meta WHERE id=1"))[0].version,
      );
      if (version === 1) return;
      if (version !== 0) throw new Error("Version de schéma inconnue.");
      const previous = await load(q);
      if (Object.values(previous).some((rows) => rows.length))
        throw new Error(
          "Tables métier non vides sans version : migration manuelle requise.",
        );
      let state = initial;
      if (await db.hasTable(q, "service_state")) {
        const legacy = await q("SELECT payload FROM service_state WHERE id=1");
        if (legacy.length) state = JSON.parse(legacy[0].payload);
      }
      await save(q, previous, schema.encode(state));
      await q("UPDATE repository_meta SET version=1 WHERE id=1");
    });
    return {
      read: () => db.transaction(async (q) => schema.decode(await load(q))),
      transaction: (fn) =>
        db.transaction(async (q) => {
          const previous = await load(q),
            state = schema.decode(previous);
          const result = fn(state);
          if (result && typeof result.then === "function")
            throw new Error("Une mutation doit être synchrone.");
          await save(q, previous, schema.encode(state));
          return result;
        }),
      close: () => db.close(),
    };
  } catch (error) {
    await db.close();
    throw error;
  }
}
