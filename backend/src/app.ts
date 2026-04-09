import cors from "cors";
import express from "express";
import { config } from "./config.js";
import { healthRoutes } from "./routes/healthRoutes.js";
import { scoresRoutes } from "./routes/scoresRoutes.js";
import { leaderboardRoutes } from "./routes/leaderboardRoutes.js";
import { usersRoutes } from "./routes/usersRoutes.js";

export function createApp() {
  const app = express();

  app.use(
    cors({
      origin: config.cors.origin === "*" ? true : config.cors.origin,
    }),
  );
  app.use(express.json({ limit: "32kb" }));

  app.use(healthRoutes());
  app.use(scoresRoutes());
  app.use(leaderboardRoutes());
  app.use(usersRoutes());

  return app;
}

