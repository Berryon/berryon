/**
 * Dev-only bootstrap: load apps/api/.env into process.env before any
 * application module executes. Wired up via `tsx --import ./src/bootstrap.ts`
 * in package.json's `dev` script.
 *
 * Production never uses this — Zeabur injects env vars directly into
 * process.env before the Node process starts.
 *
 * Keep this file minimal: a single `import "dotenv/config"` avoids the
 * ESM hoisting foot-gun where dotenv.config() appears to run first but
 * is actually preceded by hoisted module imports.
 */
import "dotenv/config";
