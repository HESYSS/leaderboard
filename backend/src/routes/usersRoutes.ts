import { Router } from "express";
import { usersController } from "../controllers/usersController.js";

export function usersRoutes(): Router {
  const router = Router();
  router.get("/users/search", usersController.search);
  router.get("/users/:id/rank", usersController.rank);
  return router;
}
