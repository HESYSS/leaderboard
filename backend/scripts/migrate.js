import dotenv from "dotenv";
import path from "node:path";
import { fileURLToPath } from "node:url";
import mysql from "mysql2/promise";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
dotenv.config({ path: path.resolve(__dirname, "..", ".env") });

function getEnv(name, fallback) {
  const value = process.env[name] ?? fallback;
  if (value === undefined || value === "") {
    throw new Error(`Missing required env var: ${name}`);
  }
  return value;
}

const db = {
  host: getEnv("DB_HOST", "127.0.0.1"),
  port: Number.parseInt(process.env.DB_PORT ?? "3306", 10),
  user: getEnv("DB_USER", "app"),
  password: getEnv("DB_PASSWORD", "app"),
  database: getEnv("DB_NAME", "leaderboard"),
};

async function columnExists(connection, table, column) {
  const [rows] = await connection.query(
    `
    SELECT COLUMN_NAME
    FROM information_schema.COLUMNS
    WHERE TABLE_SCHEMA = DATABASE()
      AND TABLE_NAME = ?
      AND COLUMN_NAME = ?
    `.trim(),
    [table, column],
  );
  return rows.length > 0;
}

async function indexExists(connection, table, indexName) {
  const [rows] = await connection.query(
    `
    SELECT DISTINCT INDEX_NAME
    FROM information_schema.STATISTICS
    WHERE TABLE_SCHEMA = DATABASE()
      AND TABLE_NAME = ?
      AND INDEX_NAME = ?
    `.trim(),
    [table, indexName],
  );
  return rows.length > 0;
}

async function addColumnIfMissing(connection, table, column, ddl) {
  const exists = await columnExists(connection, table, column);
  if (exists) return;
  console.log(`Adding column ${table}.${column}`);
  await connection.query(`ALTER TABLE \`${table}\` ADD COLUMN ${ddl}`);
}

async function addIndexIfMissing(connection, table, indexName, ddl) {
  const exists = await indexExists(connection, table, indexName);
  if (exists) return;
  console.log(`Adding index ${table}.${indexName}`);
  await connection.query(`ALTER TABLE \`${table}\` ADD ${ddl}`);
}

async function main() {
  const connection = await mysql.createConnection({
    host: db.host,
    port: db.port,
    user: db.user,
    password: db.password,
    database: db.database,
    timezone: "Z",
    multipleStatements: false,
  });

  try {
    console.log("Running migrations (idempotent)...");

    await addColumnIfMissing(connection, "users", "total_score", "`total_score` BIGINT NOT NULL DEFAULT 0");
    await addColumnIfMissing(connection, "users", "scores_count", "`scores_count` INT NOT NULL DEFAULT 0");
    await addColumnIfMissing(connection, "users", "last_activity", "`last_activity` DATETIME(3) NULL DEFAULT NULL");
    await addIndexIfMissing(
      connection,
      "users",
      "ix_users_leaderboard",
      "INDEX `ix_users_leaderboard` (`total_score`, `last_activity`, `id`)",
    );

    await addColumnIfMissing(connection, "scores", "processed_at", "`processed_at` DATETIME(3) NULL");
    await addIndexIfMissing(connection, "scores", "ix_scores_created_at", "INDEX `ix_scores_created_at` (`created_at`)");
    await addIndexIfMissing(
      connection,
      "scores",
      "ix_scores_processed_id",
      "INDEX `ix_scores_processed_id` (`processed_at`, `id`)",
    );

    console.log("Migrations done.");
  } finally {
    await connection.end();
  }
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});

