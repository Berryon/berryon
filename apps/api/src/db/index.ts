import { sql } from "drizzle-orm";
import type { PostgresJsDatabase } from "drizzle-orm/postgres-js";
import { drizzle } from "drizzle-orm/postgres-js";
import postgres from "postgres";
import * as schema from "./schema";

/**
 * Database connection (lazy initialization)
 * Using postgres.js driver with Drizzle ORM
 * Note: DATABASE_URL is validated via the env singleton in env.ts
 */
let _db: PostgresJsDatabase<typeof schema> | null = null;
let _client: ReturnType<typeof postgres> | null = null;

export const getDb = () => {
  if (!_db) {
    if (!process.env.DATABASE_URL) {
      throw new Error("DATABASE_URL is not set");
    }
    const parsedPoolMax = Number.parseInt(process.env.DB_POOL_MAX ?? "", 10);
    const max = Number.isFinite(parsedPoolMax) && parsedPoolMax > 0 ? parsedPoolMax : 15;
    const parsedStatementTimeout = Number.parseInt(process.env.DB_STATEMENT_TIMEOUT_MS ?? "", 10);
    const parsedIdleInTxTimeout = Number.parseInt(process.env.DB_IDLE_IN_TX_TIMEOUT_MS ?? "", 10);
    const connectionParams: Record<string, number> = {};
    if (Number.isFinite(parsedStatementTimeout) && parsedStatementTimeout > 0) {
      connectionParams.statement_timeout = parsedStatementTimeout;
    }
    if (Number.isFinite(parsedIdleInTxTimeout) && parsedIdleInTxTimeout > 0) {
      connectionParams.idle_in_transaction_session_timeout = parsedIdleInTxTimeout;
    }
    // Configure connection pool for production.
    // Do not set aggressive global statement/idle-in-tx timeouts by default because
    // Stripe checkout transactions and operational scripts share this pool.
    _client = postgres(process.env.DATABASE_URL, {
      max, // Maximum connections in pool
      idle_timeout: 20, // Close idle connections after 20 seconds
      connect_timeout: 10, // Connection timeout in seconds
      max_lifetime: 60 * 30, // Max connection lifetime: 30 minutes
      prepare: process.env.DB_PREPARE !== "false",
      ...(Object.keys(connectionParams).length > 0 ? { connection: connectionParams } : {}),
    });
    _db = drizzle(_client, { schema });
  }
  return _db;
};

export const getSqlClient = () => {
  getDb();
  return _client!;
};

// For convenience, export as db (but this will initialize immediately if accessed)
export const db = new Proxy({} as PostgresJsDatabase<typeof schema>, {
  get(_target, prop) {
    return getDb()[prop as keyof PostgresJsDatabase<typeof schema>];
  },
});

/**
 * Check database health by running a simple query
 * Used by health check endpoint
 */
export async function checkDatabaseHealth(): Promise<{
  healthy: boolean;
  error?: string;
}> {
  try {
    const db = getDb();
    await db.execute(sql`SELECT 1`);
    return { healthy: true };
  } catch (error) {
    const message = error instanceof Error ? error.message : "Unknown database error";
    console.error("[Database] Health check failed:", message);
    return { healthy: false, error: message };
  }
}

/**
 * Close database connections gracefully
 * Called during shutdown
 */
export async function closeDatabase(): Promise<void> {
  if (_client) {
    try {
      await _client.end();
      _client = null;
      _db = null;
      console.log("[Database] Connections closed");
    } catch (error) {
      console.error("[Database] Error closing connections:", error);
    }
  }
}
