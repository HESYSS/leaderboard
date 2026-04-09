import { createApp } from "./app.js";
import { config } from "./config.js";

const app = createApp();

const server = app.listen(config.port, () => {
  console.log(`API listening on http://localhost:${config.port}`);
});

process.on("SIGINT", () => server.close());
process.on("SIGTERM", () => server.close());

