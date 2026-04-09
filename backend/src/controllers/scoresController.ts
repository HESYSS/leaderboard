import type { Request, Response } from "express";
import { badRequest, isInt } from "../http.js";
import { scoresService } from "../services/scoresService.js";
import { kickWorker } from "../autoWorker.js";

export const scoresController = {
  async create(req: Request, res: Response) {
    const userId = (req.body as { user_id?: unknown }).user_id;
    const value = (req.body as { value?: unknown }).value;

    if (!isInt(userId)) {
      return res.status(400).json(badRequest("Validation error", [{ field: "user_id", error: "must be integer" }]));
    }
    if (!isInt(value)) {
      return res.status(400).json(badRequest("Validation error", [{ field: "value", error: "must be integer" }]));
    }

    try {
      const created = await scoresService.createScore({ userId, value });
      kickWorker();
      res.status(201).json({
        id: created.id,
        user_id: created.user_id,
        value: created.value,
        created_at: created.created_at.toISOString(),
      });
    } catch (error) {
      console.error("POST /scores failed:", (error as Error).message);
      if ((error as Error).message === "USER_NOT_FOUND") {
        return res.status(404).json({ message: "User not found" });
      }
      res.status(500).json({ message: "Internal error" });
    }
  },
};
