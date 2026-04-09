import dotenv from "dotenv";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
dotenv.config({ path: path.resolve(__dirname, "..", ".env") });

function getEnv(name: string, fallback?: string): string {
  const value = process.env[name] ?? fallback;
  if (value === undefined || value === "") {
    throw new Error(`Missing required env var: ${name}`);
  }
  return value;
}

export const config = {
  port: Number.parseInt(process.env.PORT ?? "3001", 10),
  db: {
    host: getEnv("DB_HOST", "127.0.0.1"),
    port: Number.parseInt(process.env.DB_PORT ?? "3306", 10),
    user: getEnv("DB_USER", "app"),
    password: getEnv("DB_PASSWORD", "app"),
    database: getEnv("DB_NAME", "leaderboard"),
    connectionLimit: Number.parseInt(process.env.DB_POOL_SIZE ?? "10", 10),
  },
  cors: {
    origin: process.env.CORS_ORIGIN ?? "*",
  },
  redis: {
    url: process.env.REDIS_URL ?? "redis://127.0.0.1:6379",
  },
  cache: {
    leaderboardTtlSeconds: Number.parseInt(process.env.LEADERBOARD_CACHE_TTL_SECONDS ?? "2", 10),
  },
  autoWorker: {
    enabled: process.env.AUTO_WORKER_ON_POST === "1",
  },
};
