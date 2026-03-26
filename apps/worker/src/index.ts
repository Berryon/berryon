import path from "node:path";
import { fileURLToPath } from "node:url";
import dotenv from "dotenv";
import { closeDatabase } from "../../api/src/db/index.js";
import { startWorker } from "../../api/src/worker.js";
import { validateWorkerEnv } from "./env.js";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

// Load .env from apps/api (shared env file)
dotenv.config({ path: path.resolve(__dirname, "../../api/.env") });

const env = validateWorkerEnv();

void startWorker(env).catch(async (error) => {
  console.error("[Worker] Fatal error", error);
  await closeDatabase();
  process.exit(1);
});
