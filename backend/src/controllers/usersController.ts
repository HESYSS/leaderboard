import type { Request, Response } from "express";
import { badRequest } from "../http.js";
import { usersService } from "../services/usersService.js";

function parseLimit(value: unknown, fallback: number): number {
  if (typeof value !== "string") return fallback;
  if (!/^\d+$/.test(value)) return fallback;
  const n = Number.parseInt(value, 10);
  if (!Number.isFinite(n)) return fallback;
  return Math.max(1, Math.min(50, n));
}

function parsePage(value: unknown, fallback: number): number {
  if (typeof value !== "string") return fallback;
  if (!/^\d+$/.test(value)) return fallback;
  const n = Number.parseInt(value, 10);
  if (!Number.isFinite(n)) return fallback;
  return Math.max(1, n);
}

export const usersController = {
  async search(req: Request, res: Response) {
    try {
      const q = (typeof req.query.q === "string" ? req.query.q : typeof req.query.query === "string" ? req.query.query : "").trim();
      const limit = parseLimit(req.query.limit, 20);
      const page = parsePage(req.query.page, 1);
      const offset = (page - 1) * limit;

      const { total, items } = await usersService.search({ query: q, limit, offset });
      res.json({ page, limit, total, items });
    } catch (error) {
      console.error("GET /users/search failed:", (error as Error).message);
      res.status(500).json({ message: "Internal error" });
    }
  },

  async rank(req: Request, res: Response) {
    const userId = Number.parseInt(req.params.id, 10);
    if (!Number.isFinite(userId) || !Number.isInteger(userId)) {
      return res.status(400).json(badRequest("Validation error", [{ field: "id", error: "must be integer" }]));
    }

    try {
      const result = await usersService.getRank({ userId });
      if (!result) {
        return res.status(404).json({ message: "User not found" });
      }
      res.json({
        user_id: result.user_id,
        username: result.username,
        rank: result.rank,
        total_score: result.total_score,
      });
    } catch (error) {
      console.error("GET /users/:id/rank failed:", (error as Error).message);
      res.status(500).json({ message: "Internal error" });
    }
  },
};
