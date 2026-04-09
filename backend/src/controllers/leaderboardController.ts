import type { Request, Response } from "express";
import { leaderboardService } from "../services/leaderboardService.js";
import { config } from "../config.js";
import { redisGet, redisSetEx } from "../redis.js";

function parsePositiveInt(value: unknown): number | null {
  if (typeof value !== "string") return null;
  if (!/^\d+$/.test(value)) return null;
  const n = Number.parseInt(value, 10);
  return Number.isFinite(n) && n > 0 ? n : null;
}

export const leaderboardController = {
  async list(req: Request, res: Response) {
    try {
      const page = parsePositiveInt(req.query.page) ?? 1;
      const limitRaw = parsePositiveInt(req.query.limit) ?? 100;
      const limit = Math.min(100, limitRaw);
      const offset = (page - 1) * limit;

      // Leaderboard is defined as "Top 100" when not searching (search is a separate endpoint).
      // So we cap pagination to the first 100 rows to keep UI consistent.
      const TOP_N = 100;
      if (offset >= TOP_N) {
        res.json({ page, limit, total: TOP_N, items: [] });
        return;
      }

      const effectiveLimit = Math.min(limit, TOP_N - offset);

      const cacheKey = `leaderboard:top100:page:${page}:limit:${limit}`;
      const ttl = Math.max(0, config.cache.leaderboardTtlSeconds);
      if (ttl > 0) {
        const cached = await redisGet(cacheKey);
        if (cached) {
          res.setHeader("X-Cache", "HIT");
          res.type("application/json").send(cached);
          return;
        }
      }

      const [items, totalUsers] = await Promise.all([
        leaderboardService.getPage({ limit: effectiveLimit, offset }),
        leaderboardService.getTotalUsers(),
      ]);
      const total = Math.min(TOP_N, totalUsers);

      const payload = {
        page,
        limit,
        total,
        items: items.map((row, index) => ({
          rank: offset + index + 1,
          user_id: row.user_id,
          username: row.username,
          total_score: row.total_score,
          average_score: row.average_score,
          last_activity: row.last_activity ? row.last_activity.toISOString() : null,
        })),
      };

      const json = JSON.stringify(payload);
      if (ttl > 0) {
        await redisSetEx(cacheKey, ttl, json);
        res.setHeader("X-Cache", "MISS");
      }
      res.type("application/json").send(json);
    } catch (error) {
      console.error("GET /leaderboard failed:", (error as Error).message);
      res.status(500).json({ message: "Internal error" });
    }
  },
};
