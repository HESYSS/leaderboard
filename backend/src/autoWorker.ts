import { config } from "./config.js";
import { processScoresBatch } from "./workerProcessor.js";

let running = false;
let rerunRequested = false;

function envInt(name: string, fallback: number): number {
  const raw = process.env[name];
  if (!raw) return fallback;
  const value = Number.parseInt(raw, 10);
  return Number.isFinite(value) ? value : fallback;
}

export function kickWorker(): void {
  if (!config.autoWorker.enabled) return;

  if (running) {
    rerunRequested = true;
    return;
  }

  running = true;

  const batchSize = Math.max(1, envInt("AUTO_WORKER_BATCH", 1000));
  const maxBatches = Math.max(1, envInt("AUTO_WORKER_MAX_BATCHES", 20));
  const maxMs = Math.max(50, envInt("AUTO_WORKER_MAX_MS", 800));

  void (async () => {
    try {
      while (true) {
        rerunRequested = false;
        const started = Date.now();
        let batches = 0;

        while (true) {
          const processed = await processScoresBatch(batchSize);
          if (processed === 0) break;

          batches += 1;
          if (batches >= maxBatches) break;
          if (Date.now() - started >= maxMs) break;
        }

        if (!rerunRequested) break;
      }
    } catch (error) {
      console.error("Auto-worker failed:", (error as Error).message);
    } finally {
      running = false;
    }
  })();
}

