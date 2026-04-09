import { Router } from "express";
import { leaderboardController } from "../controllers/leaderboardController.js";

export function leaderboardRoutes(): Router {
  const router = Router();
  router.get("/leaderboard", leaderboardController.list);
  return router;
}

