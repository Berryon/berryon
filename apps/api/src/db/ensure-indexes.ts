#!/usr/bin/env tsx
// One-shot script to create/verify non-blocking CONCURRENTLY performance indexes
// outside container startup and outside Drizzle's single-transaction migrator.
// Run manually or in a pre/post-deploy job via `pnpm --filter @repo/api db:indexes`.

import postgres from "postgres";
import { ensureConcurrentIndexes } from "./concurrent-indexes";

async function main() {
  const databaseUrl =
    process.env.NODE_ENV === "test"
      ? process.env.DATABASE_URL
      : process.env.DATABASE_URL_UNPOOLED || process.env.DATABASE_URL;
  if (!databaseUrl) {
    console.error("[db:indexes] DATABASE_URL is not set");
    process.exit(1);
  }

  console.log("[db:indexes] ensuring concurrent performance indexes");
  const client = postgres(databaseUrl, {
    max: 1,
    connect_timeout: 15,
    connection: {
      statement_timeout: 0,
    },
  });

  try {
    await ensureConcurrentIndexes(client);
    console.log("[db:indexes] done");
  } catch (error) {
    console.error("[db:indexes] failed:", error);
    process.exit(1);
  } finally {
    await client.end({ timeout: 5 });
  }
}

main();
