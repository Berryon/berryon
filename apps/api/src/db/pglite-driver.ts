import { AsyncLocalStorage } from "node:async_hooks";
import crypto from "node:crypto";
import {
  existsSync,
  mkdirSync,
  readdirSync,
  readFileSync,
  renameSync,
  rmdirSync,
  rmSync,
} from "node:fs";
import path from "node:path";
import { PGlite, type Results } from "@electric-sql/pglite";
import type { DbClient, Pool, PoolClient, QueryResult, TxClient } from "@mastra/pg";
import { drizzle, type PgliteDatabase } from "drizzle-orm/pglite";
import type { BackfillSqlTag } from "./backfill-project-editor-types";
import { backupDatabase, DatabaseOpenError, latestBackup } from "./desktop-backup";
import * as schema from "./schema";

export type ArrayLikeExecuteResult<T> = T[] & Results<T>;

export function normalizePgliteExecuteResult<T>(
  result: Results<T> | T[],
): ArrayLikeExecuteResult<T> {
  if (Array.isArray(result)) {
    return result as ArrayLikeExecuteResult<T>;
  }
  const rows = Array.isArray(result.rows) ? [...result.rows] : [];
  return Object.assign(rows, result) as ArrayLikeExecuteResult<T>;
}

const pgliteTxContext = new AsyncLocalStorage<boolean>();
const TX_GUARDED_METHODS = new Set([
  "execute",
  "transaction",
  "select",
  "selectDistinct",
  "selectDistinctOn",
  "insert",
  "update",
  "delete",
  "with",
]);

function wrapExecutor<T extends object>(target: T, isTransactionScoped = false): T {
  return new Proxy(target, {
    get(obj, prop, receiver) {
      if (
        !isTransactionScoped &&
        typeof prop === "string" &&
        TX_GUARDED_METHODS.has(prop) &&
        pgliteTxContext.getStore() === true
      ) {
        return () => {
          throw new Error(
            "PGlite single-connection deadlock guard: cannot use global db inside db.transaction(); pass tx explicitly.",
          );
        };
      }
      if (!isTransactionScoped && prop === "query" && pgliteTxContext.getStore() === true) {
        throw new Error(
          "PGlite single-connection deadlock guard: cannot use global db.query inside db.transaction(); pass tx explicitly.",
        );
      }
      if (prop === "execute") {
        const origExecute = Reflect.get(obj, prop, obj) as (
          ...args: unknown[]
        ) => Promise<Results<unknown>>;
        return async (...args: unknown[]) => {
          const res = await origExecute.apply(obj, args);
          return normalizePgliteExecuteResult(res);
        };
      }
      if (prop === "transaction") {
        const origTx = Reflect.get(obj, prop, obj) as (
          fn: (tx: object) => Promise<unknown>,
          config?: unknown,
        ) => Promise<unknown>;
        return (fn: (tx: object) => Promise<unknown>, config?: unknown) =>
          origTx.call(
            obj,
            (tx) => pgliteTxContext.run(true, () => fn(wrapExecutor(tx, true))),
            config,
          );
      }
      const value = Reflect.get(obj, prop, receiver);
      return typeof value === "function" ? value.bind(obj) : value;
    },
  });
}

export interface PgliteDatabaseHandle {
  client: PGlite;
  db: PgliteDatabase<typeof schema>;
}

async function initializeDataDir(dataDir: string) {
  const staging = `${dataDir}.initializing`;
  rmSync(staging, { recursive: true, force: true });
  const client = await PGlite.create({ dataDir: staging });
  await client.close();
  rmdirSync(dataDir);
  renameSync(staging, dataDir);
}

export async function createPgliteDatabase(dataDir?: string): Promise<PgliteDatabaseHandle> {
  let client: PGlite;
  if (dataDir && dataDir !== "memory://") {
    try {
      mkdirSync(dataDir, { recursive: true });
      if (!existsSync(path.join(dataDir, "PG_VERSION"))) {
        if (
          readdirSync(dataDir).length ||
          (process.env.DESKTOP_MODE === "true" && latestBackup(dataDir))
        ) {
          throw new Error("Missing database version file");
        }
        await initializeDataDir(dataDir);
      }
      client = await PGlite.create({
        dataDir,
        startParams: PGlite.defaultStartParams.filter((param) => param !== "-F"),
      });
    } catch (error) {
      throw new DatabaseOpenError(error);
    }
  } else {
    client = await PGlite.create();
  }
  const rawDb = drizzle(client, { schema });
  const db = wrapExecutor(rawDb);
  return { client, db };
}

interface DrizzleJournal {
  entries: Array<{ idx: number; version: string; when: number; tag: string; breakpoints: boolean }>;
}

export async function runPgliteMigrations(
  client: PGlite,
  migrationsFolder: string,
): Promise<{ applied: number; skipped: number }> {
  const journalPath = path.join(migrationsFolder, "meta", "_journal.json");
  const journal = JSON.parse(readFileSync(journalPath, "utf8")) as DrizzleJournal;

  await client.exec(`
    CREATE SCHEMA IF NOT EXISTS "drizzle";
    CREATE TABLE IF NOT EXISTS "drizzle"."__drizzle_migrations" (
      id SERIAL PRIMARY KEY,
      hash text NOT NULL,
      created_at bigint
    );
  `);

  const existing = await client.query<{ hash: string; created_at: string | number | null }>(
    `SELECT hash, created_at FROM "drizzle"."__drizzle_migrations" ORDER BY created_at ASC`,
  );
  const lastRow = existing.rows.at(-1);
  const lastCreatedAt =
    lastRow?.created_at !== undefined && lastRow?.created_at !== null
      ? Number(lastRow.created_at)
      : -1;
  const maxJournalWhen = journal.entries.reduce((max, entry) => Math.max(max, entry.when), -1);
  if (lastCreatedAt > maxJournalWhen) {
    throw new Error(
      `Database schema version (${lastCreatedAt}) is newer than this app supports (${maxJournalWhen}). Please update Berryon.`,
    );
  }

  const backupDir =
    process.env.DESKTOP_MODE === "true" && client.dataDir === process.env.PGLITE_DATA_DIR
      ? client.dataDir
      : undefined;
  const backup = async (kind: "upgrade" | "startup") => {
    if (!backupDir) return;
    await client.exec("CHECKPOINT");
    backupDatabase(backupDir, kind);
  };
  if (lastRow && lastCreatedAt < maxJournalWhen) await backup("upgrade");
  let applied = 0;
  let skipped = 0;
  for (const entry of journal.entries) {
    if (entry.when <= lastCreatedAt) {
      skipped += 1;
      continue;
    }
    const sqlText = readFileSync(path.join(migrationsFolder, `${entry.tag}.sql`), "utf8");
    const hash = crypto.createHash("sha256").update(sqlText).digest("hex");
    await client.transaction(async (tx) => {
      for (const chunk of sqlText.split("--> statement-breakpoint")) {
        const trimmed = chunk.trim();
        if (!trimmed) continue;
        await tx.exec(trimmed);
      }
      await tx.query(
        `INSERT INTO "drizzle"."__drizzle_migrations" ("hash", "created_at") VALUES ($1, $2)`,
        [hash, entry.when],
      );
    });
    applied += 1;
  }

  if (!lastRow || !applied) await backup("startup");
  return { applied, skipped };
}

export function createPgliteSqlTag(client: Pick<PGlite, "sql">): BackfillSqlTag {
  return async <T extends readonly object[]>(
    strings: TemplateStringsArray,
    ...values: (string | number)[]
  ): Promise<T> => {
    const result = await client.sql(strings, ...values);
    return result.rows as unknown as T;
  };
}

function toPgQueryResult<T = Record<string, unknown>>(res: Results<T>): QueryResult {
  return {
    rows: res.rows as Record<string, unknown>[],
    rowCount: typeof res.affectedRows === "number" ? res.affectedRows : res.rows.length,
    command: "",
    oid: 0,
    fields: res.fields.map((f) => ({
      name: f.name,
      tableID: 0,
      columnID: 0,
      dataTypeID: f.dataTypeID,
      dataTypeSize: 0,
      dataTypeModifier: 0,
      format: "text",
    })),
  };
}

function buildTxClient(runner: Pick<PGlite, "query">): TxClient {
  const execQuery = async (query: string, values?: unknown[]) => {
    const res = await runner.query(query, values);
    return toPgQueryResult(res);
  };
  const manyOrNone = async <T = unknown>(query: string, values?: unknown[]): Promise<T[]> => {
    const res = await runner.query<T>(query, values);
    return res.rows;
  };
  return {
    query: execQuery,
    none: async (query, values) => {
      await runner.query(query, values);
      return null;
    },
    one: async <T = unknown>(query: string, values?: unknown[]): Promise<T> => {
      const rows = await manyOrNone<T>(query, values);
      if (rows.length !== 1) {
        throw new Error(`Expected exactly 1 row, got ${rows.length}`);
      }
      return rows[0]!;
    },
    oneOrNone: async <T = unknown>(query: string, values?: unknown[]): Promise<T | null> => {
      const rows = await manyOrNone<T>(query, values);
      if (rows.length > 1) {
        throw new Error(`Expected at most 1 row, got ${rows.length}`);
      }
      return rows[0] ?? null;
    },
    any: manyOrNone,
    manyOrNone,
    many: async <T = unknown>(query: string, values?: unknown[]): Promise<T[]> => {
      const rows = await manyOrNone<T>(query, values);
      if (rows.length === 0) {
        throw new Error("Expected at least 1 row, got 0");
      }
      return rows;
    },
    batch: async <T>(promises: Promise<T>[]): Promise<T[]> => Promise.all(promises),
  };
}

export function createPgliteMastraDbClient(client: PGlite): DbClient {
  const base = buildTxClient(client);
  const poolStub = {
    query: (query: string, values?: unknown[]) => base.query(query, values),
    end: async () => undefined,
  } as unknown as Pool;

  return {
    $pool: poolStub,
    connect: async () =>
      ({
        query: (query: string, values?: unknown[]) => base.query(query, values),
        release: () => undefined,
      }) as unknown as PoolClient,
    none: base.none,
    one: base.one,
    oneOrNone: base.oneOrNone,
    any: base.any,
    manyOrNone: base.manyOrNone,
    many: base.many,
    query: base.query,
    tx: async <T>(callback: (t: TxClient) => Promise<T>): Promise<T> =>
      client.transaction(async (tx) => callback(buildTxClient(tx))),
  };
}
