/**
 * API startup bootstrap: load local `.env` (if present), strip empty-string
 * env vars injected by Docker Compose templates (so AI SDK validators do not
 * reject `""`), and initialize Sentry before application modules load.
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
