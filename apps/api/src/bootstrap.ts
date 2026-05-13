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

initSentry();
