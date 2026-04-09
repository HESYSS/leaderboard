import { processScoresBatch } from "./workerProcessor.js";

function envInt(name: string, fallback: number): number {
  const raw = process.env[name];
  if (!raw) return fallback;
  const value = Number.parseInt(raw, 10);
  return Number.isFinite(value) ? value : fallback;
}

function sleep(ms: number): Promise<void> {
  return new Promise((r) => setTimeout(r, ms));
}

async function processBatch(batchSize: number): Promise<number> {
  return processScoresBatch(batchSize);
}

async function main(): Promise<void> {
  const batchSize = Math.max(1, envInt("WORKER_BATCH", 1000));
  const sleepMs = Math.max(50, envInt("WORKER_SLEEP_MS", 200));
  const once = process.env.WORKER_ONCE === "1";

  console.log(`Worker started. batch=${batchSize} sleepMs=${sleepMs} once=${once}`);

  while (true) {
    const processed = await processBatch(batchSize);
    if (processed > 0) {
      console.log(`Processed ${processed} score events`);
      continue;
    }

    if (once) {
      console.log("No pending score events. Exiting.");
      return;
    }

    await sleep(sleepMs);
  }
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
