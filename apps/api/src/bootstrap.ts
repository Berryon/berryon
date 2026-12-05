/**
 * Dev-only bootstrap: load apps/api/.env into process.env before any
 * application module executes. Wired up via `tsx --import ./src/bootstrap.ts`
 * in package.json's `dev` script.
 *
 * Production never uses this — Zeabur injects env vars directly into
 * process.env before the Node process starts.
 *
 * Keep this file minimal: dotenv must be imported before anything that reads
 * process.env, then runtime instrumentation can initialize before app modules.
 */
import "dotenv/config";
import { initSentry } from "./sentry";

// Empty strings injected by Docker Compose `.env` templates break SDK baseURL validators.
for (const key of [
  "OPENAI_BASE_URL",
  "ANTHROPIC_BASE_URL",
  "DEEPSEEK_BASE_URL",
  "APIMART_BASE_URL",
  "ANTHROPIC_MODEL",
  "DEEPSEEK_MODEL",
  "OPENAI_API_KEY",
  "ANTHROPIC_API_KEY",
  "DEEPSEEK_API_KEY",
  "APIMART_API_KEY",
  "FAL_KEY",
]) {
  if (process.env[key]?.trim() === "") {
    delete process.env[key];
  }
}

initSentry();
