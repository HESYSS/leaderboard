import { randomInt } from "node:crypto";
import mysql from "mysql2/promise";
import { config } from "../src/config.js";
import "../src/prisma.js";
import { processScoresBatch } from "../src/workerProcessor.js";

function envInt(name: string, fallback: number): number {
  const raw = process.env[name];
  if (!raw) return fallback;
  const value = Number.parseInt(raw, 10);
  if (!Number.isFinite(value) || value <= 0) return fallback;
  return value;
}

function formatUsername(i: number): string {
  return `user${String(i).padStart(6, "0")}`;
}

function randomScoreValue(): number {
  return randomInt(1, 301);
}

function randomDateWithinDays(days: number): Date {
  const now = Date.now();
  const delta = randomInt(0, days * 24 * 60 * 60 * 1000);
  return new Date(now - delta);
}

async function main(): Promise<void> {
  const usersCount = envInt("SEED_USERS", 100_000);
  const scoresCount = envInt("SEED_SCORES", 500_000);
  const batchSize = envInt("SEED_BATCH", 1000);
  const runWorker = process.env.SEED_RUN_WORKER !== "0";

  const connection = await mysql.createConnection({
    host: config.db.host,
    port: config.db.port,
    user: config.db.user,
    password: config.db.password,
    database: config.db.database,
    timezone: "Z",
    multipleStatements: false,
  });

  console.log(`Seeding: users=${usersCount} scores=${scoresCount} batch=${batchSize}`);

  try {
    // Users
    await connection.beginTransaction();
    for (let start = 1; start <= usersCount; start += batchSize) {
      const end = Math.min(usersCount, start + batchSize - 1);
      const usernames: string[] = [];
      for (let i = start; i <= end; i++) usernames.push(formatUsername(i));

      const valuesSql = usernames.map(() => "(?)").join(",");
      const sql = `INSERT IGNORE INTO users (username) VALUES ${valuesSql}`;
      await connection.query(sql, usernames);

      if (start === 1 || start % (batchSize * 10) === 1) {
        console.log(`Inserted users: ${end}/${usersCount}`);
      }
    }
    await connection.commit();

    const [idRows] = await connection.query<Array<{ min_id: number; max_id: number; cnt: number }>>(
      "SELECT MIN(id) AS min_id, MAX(id) AS max_id, COUNT(*) AS cnt FROM users",
    );
    const minId = idRows[0]?.min_id ?? 1;
    const maxId = idRows[0]?.max_id ?? usersCount;
    const totalUsers = idRows[0]?.cnt ?? usersCount;
    console.log(`Users in DB: ${totalUsers} (id range ${minId}..${maxId})`);

    // Scores
    const rowsPerBatch = Math.max(1, Math.min(batchSize, 5000));
    const commitEvery = envInt("SEED_COMMIT_EVERY", 50_000);
    let sinceCommit = 0;
    await connection.beginTransaction();
    for (let inserted = 0; inserted < scoresCount; inserted += rowsPerBatch) {
      const take = Math.min(rowsPerBatch, scoresCount - inserted);
      const tuples: Array<[number, number, Date]> = [];
      for (let i = 0; i < take; i++) {
        const userId = randomInt(minId, maxId + 1);
        tuples.push([userId, randomScoreValue(), randomDateWithinDays(30)]);
      }

      const valuesSql = tuples.map(() => "(?,?,?)").join(",");
      const flat = tuples.flatMap((t) => t);
      const sql = `INSERT INTO scores (user_id, value, created_at) VALUES ${valuesSql}`;
      await connection.query(sql, flat);

      const done = inserted + take;
      if (done === take || done % (rowsPerBatch * 20) === 0) {
        console.log(`Inserted scores: ${done}/${scoresCount}`);
      }

      sinceCommit += take;
      if (sinceCommit >= commitEvery) {
        await connection.commit();
        await connection.beginTransaction();
        sinceCommit = 0;
      }
    }
    await connection.commit();

    console.log("Seeding completed.");

    if (runWorker) {
      console.log("Running worker to build aggregates in users...");
      const workerBatch = envInt("SEED_WORKER_BATCH", 2000);
      while (true) {
        const processed = await processScoresBatch(workerBatch);
        if (processed === 0) break;
        console.log(`Worker processed ${processed} events`);
      }
      console.log("Worker completed.");
    }
  } catch (error) {
    try {
      await connection.rollback();
    } catch {}
    console.error("Seeding failed:", (error as Error).message);
    process.exitCode = 1;
  } finally {
    await connection.end();
  }
}

main().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
