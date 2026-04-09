import { Router } from "express";
import { scoresController } from "../controllers/scoresController.js";

export function scoresRoutes(): Router {
  const router = Router();
  router.post("/scores", scoresController.create);
  return router;
}

