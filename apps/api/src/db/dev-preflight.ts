import { readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { sql } from "drizzle-orm";
import { appLogger } from "../lib/logger";
import { getDb } from "./index";

const SETUP_HINT = "Run `pnpm dev:setup` from the repository root, then restart `pnpm dev:api`.";

function expectedMigrationCount(): number {
  const here = path.dirname(fileURLToPath(import.meta.url));
  const journal = JSON.parse(
    readFileSync(path.resolve(here, "../../drizzle/meta/_journal.json"), "utf8"),
  ) as { entries: unknown[] };
  return journal.entries.length;
}

function describeError(error: unknown): string {
  const cause = error instanceof Error && error.cause instanceof Error ? error.cause : error;
  if (cause instanceof Error) {
    const code = (cause as Error & { code?: string }).code;
    return [code, cause.message].filter(Boolean).join(": ") || cause.name;
  }
  return String(cause);
}

export type DevDatabaseStatus =
  | { kind: "ready" }
  | { kind: "unreachable"; detail: string }
  | { kind: "pending"; applied: number; expected: number };

export async function inspectDevDatabase(): Promise<DevDatabaseStatus> {
  const db = getDb();
  try {
    await db.execute(sql`SELECT 1`);
  } catch (error) {
    return { kind: "unreachable", detail: describeError(error) };
  }

  const expected = expectedMigrationCount();
  let applied = 0;
  try {
    const rows = await db.execute<{ count: string | number }>(
      sql`SELECT count(*) AS count FROM drizzle.__drizzle_migrations`,
    );
    applied = Number(rows[0]?.count ?? 0);
  } catch {
    applied = 0;
  }
  return applied >= expected ? { kind: "ready" } : { kind: "pending", applied, expected };
}

export async function warnIfDevDatabaseNotReady(): Promise<void> {
  const status = await inspectDevDatabase();
  if (status.kind === "ready") return;

  const databaseUrl = process.env.DATABASE_URL?.replace(/\/\/([^:/@]+):[^@]*@/, "//$1:***@");
  const reason =
    status.kind === "unreachable"
      ? `Cannot connect to PostgreSQL at ${databaseUrl} (${status.detail}).`
      : `Database schema is behind: ${status.applied}/${status.expected} migrations applied.`;
  appLogger.error(
    { event: "dev_database_not_ready", ...status },
    `\n\n  [Berryon] ${reason}\n  ${SETUP_HINT}\n`,
  );
}
