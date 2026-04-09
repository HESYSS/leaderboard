import type { Request, Response } from "express";
import { pingDb } from "../db.js";

export const healthController = {
  async get(_req: Request, res: Response) {
    try {
      await pingDb();
      res.json({ ok: true });
    } catch (error) {
      console.error("GET /health failed:", (error as Error).message);
      res.status(503).json({ ok: false, message: (error as Error).message });
    }
  },
};
