import { Router } from "express";
import { healthController } from "../controllers/healthController.js";

export function healthRoutes(): Router {
  const router = Router();
  router.get("/health", healthController.get);
  return router;
}

