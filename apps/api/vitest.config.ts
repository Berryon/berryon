import path from "node:path";
import dotenv from "dotenv";
import { defineConfig } from "vitest/config";

// Load .env from current directory (apps/api/.env) before config is read
dotenv.config({ path: path.resolve(__dirname, ".env") });

export default defineConfig({
  test: {
    globals: true,
    environment: "node",
    include: ["src/**/*.test.ts"],
    setupFiles: ["./src/test/setup.ts"],
    testTimeout: 30000,
    hookTimeout: 30000,
    pool: "forks",
    poolOptions: {
      forks: {
        singleFork: true,
      },
    },
    env: {
      DATABASE_URL:
        process.env.TEST_DATABASE_URL ||
        "postgresql://postgres:postgres@localhost:5434/berryon_test",
      BETTER_AUTH_SECRET: "test-secret-key-at-least-32-characters-long",
      BETTER_AUTH_URL: "http://localhost:3000",
      AGENT_MODEL_PROTOCOL: "anthropic-messages",
      ANTHROPIC_API_KEY: "test-api-key",
      NODE_ENV: "test",
    },
  },
});
