import { closeDatabase } from "../../api/src/db/index.js";
import { startWorker } from "../../api/src/worker.js";
import { validateWorkerEnv } from "./env.js";

const env = validateWorkerEnv();

void startWorker(env).catch(async (error) => {
  console.error("[Worker] Fatal error", error);
  await closeDatabase();
  process.exit(1);
});
