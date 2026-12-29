import type { PGlite } from "@electric-sql/pglite";
import { sql } from "drizzle-orm";
import type { PgliteDatabase } from "drizzle-orm/pglite";
import type { PostgresJsDatabase } from "drizzle-orm/postgres-js";
import { drizzle } from "drizzle-orm/postgres-js";
import postgres from "postgres";
import { createPgliteDatabase } from "./pglite-driver";
import * as schema from "./schema";

export type AppDatabase = PostgresJsDatabase<typeof schema>;

/**
 * Database connection (lazy initialization for postgres.js, explicit async init for PGlite).
 * In desktop mode (`DB_DRIVER=pglite`), `initDatabase()` must be awaited before handling requests.
 */
let _db: AppDatabase | null = null;
let _activeDriver: "postgres" | "pglite" | null = null;
let _client: ReturnType<typeof postgres> | null = null;
let _pgliteClient: PGlite | null = null;
let _initPromise: Promise<AppDatabase> | null = null;

export function isPgliteDriver(sourceEnv: NodeJS.ProcessEnv = process.env): boolean {
  return sourceEnv.DB_DRIVER?.trim().toLowerCase() === "pglite";
}

export function getPgliteClient(): PGlite | null {
  return _pgliteClient;
}

export async function initDatabase(): Promise<AppDatabase> {
  const desiredDriver = isPgliteDriver() ? "pglite" : "postgres";
  if (_db && _activeDriver === desiredDriver) return _db;
  if (_db && _activeDriver !== desiredDriver) {
    await closeDatabase();
  }
  if (_initPromise) return _initPromise;

  if (desiredDriver === "pglite") {
    _initPromise = (async () => {
      const dataDir = process.env.PGLITE_DATA_DIR?.trim() || undefined;
      const handle = await createPgliteDatabase(dataDir);
      _pgliteClient = handle.client;
      _db = handle.db as unknown as AppDatabase;
      _activeDriver = "pglite";
      return _db;
    })().finally(() => {
      _initPromise = null;
    });
    return _initPromise;
  }

  return getDb();
}

export const getDb = (): AppDatabase => {
  if (!_db) {
    if (isPgliteDriver()) {
      throw new Error("PGlite database has not been initialized; call await initDatabase() first");
    }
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
    _activeDriver = "postgres";
  }
  return _db;
};

// Convenience proxy so modules can import `db` without triggering eager initialization.
export const db = new Proxy({} as AppDatabase, {
  get(_target, prop) {
    return getDb()[prop as keyof AppDatabase];
  },
});

export type { PgliteDatabase };

/**
 * Check database health by running a simple query
 * Used by health check endpoint
 */
export async function checkDatabaseHealth(): Promise<{
  healthy: boolean;
  error?: string;
}> {
  try {
    const database = getDb();
    await database.execute(sql`SELECT 1`);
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
  if (_pgliteClient) {
    try {
      const active = _pgliteClient;
      _pgliteClient = null;
      _db = null;
      _activeDriver = null;
      await active.close();
      console.log("[Database] PGlite closed");
    } catch (error) {
      console.error("[Database] Error closing PGlite:", error);
    }
  }
  if (_client) {
    try {
      await _client.end();
      _client = null;
      _db = null;
      _activeDriver = null;
      console.log("[Database] Connections closed");
    } catch (error) {
      console.error("[Database] Error closing connections:", error);
    }
  }
}
