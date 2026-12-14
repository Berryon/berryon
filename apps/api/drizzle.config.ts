import path from "node:path";
import dotenv from "dotenv";
import { defineConfig } from "drizzle-kit";

// Load .env from current directory (apps/api/.env)
dotenv.config({ path: path.resolve(__dirname, ".env") });

export default defineConfig({
  schema: [
    "./src/db/schema.ts",
    "./src/db/schema-agent-messages.ts",
    "./src/db/schema-assets.ts",
    "./src/db/schema-agent-runtime.ts",
    "./src/db/schema-brand-kits.ts",
    "./src/db/schema-moodboards.ts",
    "./src/db/schema-subjects.ts",
    "./src/db/schema-flow-showcases.ts",
    "./src/db/schema-flow-templates.ts",
    "./src/db/schema-payment-notifications.ts",
    "./src/db/schema-project-agent-memories.ts",
    "./src/db/schema-project-review.ts",
    "./src/db/schema-explore.ts",
  ],
  out: "./drizzle",
  dialect: "postgresql",
  dbCredentials: {
    url: process.env.DATABASE_URL!,
  },
});
