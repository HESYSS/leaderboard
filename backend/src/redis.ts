import { createClient } from "redis";
import type { RedisClientType } from "redis";
import { config } from "./config.js";

let client: RedisClientType | null = null;
let connecting: Promise<RedisClientType> | null = null;

function timeout(ms: number): Promise<never> {
  return new Promise((_, reject) => setTimeout(() => reject(new Error("Redis timeout")), ms));
}

async function getClient(): Promise<RedisClientType> {
  if (client) return client;
  if (connecting) return connecting;

  connecting = (async () => {
    const c = createClient({
      url: config.redis.url,
      socket: {
        connectTimeout: 200,
        reconnectStrategy: () => new Error("Redis unavailable"),
      },
    });
    c.on("error", () => {});
    try {
      await Promise.race([c.connect(), timeout(300)]);
      client = c;
      return c;
    } catch (error) {
      try {
        await c.quit();
      } catch {}
      throw error;
    }
  })();

  try {
    return await connecting;
  } finally {
    connecting = null;
  }
}

export async function redisGet(key: string): Promise<string | null> {
  try {
    const c = await getClient();
    return await c.get(key);
  } catch {
    return null;
  }
}

export async function redisSetEx(key: string, ttlSeconds: number, value: string): Promise<void> {
  try {
    const c = await getClient();
    await c.setEx(key, ttlSeconds, value);
  } catch {}
}

export async function redisIncr(key: string): Promise<number | null> {
  try {
    const c = await getClient();
    return await c.incr(key);
  } catch {
    return null;
  }
}
