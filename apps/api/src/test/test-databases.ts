// All connections used for database DDL and advisory locks go to the maintenance DB.
import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import { globSync, readFileSync, realpathSync } from "node:fs";
import { resolve } from "node:path";
import postgres from "postgres";

import {
  defaultTestDatabaseUrl,
  projects,
  workerDatabaseName,
  workerDatabasePattern,
} from "./workspace-config";

const apiRoot = resolve(import.meta.dirname, "../..");
const id = createHash("sha256")
  .update(realpathSync(resolve(apiRoot, "../..")))
  .digest("hex")
  .slice(0, 12);
const prefix = `berryon_test_${id}`;
const container =
  process.env.GITHUB_ACTIONS === "true" && Boolean(process.env.CI_POSTGRES_CONTAINER);
const template = container ? "berryon_test" : `berryon_test_tpl_${id}`;

function urlFor(name: string) {
  const url = new URL(process.env.TEST_DATABASE_URL || defaultTestDatabaseUrl);
  if (url.pathname !== "/berryon_test") throw new Error("Expected a berryon_test connection URL");
  url.pathname = `/${name}`;
  return url.href;
}

export function adminConnection() {
  return postgres(urlFor("postgres"), {
    max: 1,
    idle_timeout: 0,
    max_lifetime: 0,
    onnotice: () => {},
  });
}
type Admin = ReturnType<typeof adminConnection>;

async function describeDb(admin: Admin, name: string) {
  const [row] = await admin`SELECT shobj_description(oid, 'pg_database') AS fingerprint
    FROM pg_database WHERE datname = ${name}`;
  return row;
}

// COMMENT does not accept a bind parameter. The only interpolated literal is a SHA-256 digest.
async function stamp(admin: Admin, name: string, digest: string) {
  if (!/^[0-9a-f]{64}$/.test(digest)) throw new Error("Invalid test schema fingerprint");
  await admin`COMMENT ON DATABASE ${admin(name)} IS ${admin.unsafe(`'${digest}'`)}`;
}

async function createWorkerDatabase(admin: Admin, name: string, digest: string) {
  await admin`CREATE DATABASE ${admin(name)} TEMPLATE ${admin(template)}`;
  await admin`ALTER DATABASE ${admin(name)} SET synchronous_commit = off`;
  await stamp(admin, name, digest);
}

async function withTemplateLock<T>(work: (admin: Admin) => Promise<T>) {
  const admin = adminConnection();
  try {
    await admin`SELECT pg_advisory_lock(hashtext(${template}))`;
    return await work(admin);
  } finally {
    await admin.end();
  }
}

export async function prepareTemplate(migrations: boolean, force = false) {
  const hash = createHash("sha256").update(migrations ? "migrations" : "push");
  const files = globSync(
    [
      "drizzle.config.ts",
      "drizzle/**/*.sql",
      "drizzle/meta/_journal.json",
      "src/db/schema*.ts",
      "src/db/migrate.ts",
      "src/test/test-databases.ts",
      "../../pnpm-lock.yaml",
    ],
    { cwd: apiRoot },
  ).sort();
  for (const file of files)
    hash
      .update(file)
      .update("\0")
      .update(readFileSync(resolve(apiRoot, file)))
      .update("\0");
  const digest = hash.digest("hex");
  return withTemplateLock(async (admin) => {
    const existing = await describeDb(admin, template);
    if (!force && existing?.fingerprint === digest) return digest;
    if (!existing) await admin`CREATE DATABASE ${admin(template)}`;
    await admin`COMMENT ON DATABASE ${admin(template)} IS NULL`;
    const url = urlFor(template);
    const db = postgres(url, { max: 1, onnotice: () => {} });
    try {
      await db`DROP SCHEMA IF EXISTS public CASCADE`;
      await db`DROP SCHEMA IF EXISTS drizzle CASCADE`;
      await db`CREATE SCHEMA public`;
    } finally {
      await db.end();
    }
    const args = migrations ? ["tsx", "src/db/migrate.ts"] : ["drizzle-kit", "push", "--force"];
    // A second migration pass must find an up-to-date journal.
    for (let i = 0; i < (migrations ? 2 : 1); i++) {
      execFileSync("corepack", ["pnpm@12.5.1", "exec", ...args], {
        cwd: apiRoot,
        stdio: "inherit",
        env: { ...process.env, DATABASE_URL: url, DATABASE_URL_UNPOOLED: "" },
      });
    }
    if (!migrations) {
      const triggerDb = postgres(url, { max: 1, onnotice: () => {} });
      try {
        await triggerDb.unsafe(`
          CREATE OR REPLACE FUNCTION sync_projects_editor_type() RETURNS trigger AS $$
          BEGIN
            NEW.editor_type := CASE WHEN NEW.canvas_data->>'format' = 'berryon-node-flow' THEN 'flow' ELSE 'canvas' END;
            RETURN NEW;
          END;
          $$ LANGUAGE plpgsql;
          DROP TRIGGER IF EXISTS projects_sync_editor_type_trg ON "projects";
          CREATE TRIGGER projects_sync_editor_type_trg
          BEFORE INSERT OR UPDATE OF "canvas_data" ON "projects"
          FOR EACH ROW EXECUTE FUNCTION sync_projects_editor_type();
        `);
      } finally {
        await triggerDb.end();
      }
    }
    await admin`ALTER DATABASE ${admin(template)} IS_TEMPLATE true`;
    await stamp(admin, template, digest);
    return digest;
  });
}

export async function lockProject(admin: Admin, project: string) {
  const lockName = `${prefix}_${project}`;
  const [lock] = await admin`SELECT pg_try_advisory_lock(hashtext(${lockName})) AS acquired`;
  if (!lock.acquired) throw new Error(`Another ${project} run is active in this worktree`);
}

export async function workerUrl(project: string, poolId: string, digest: string) {
  const name = workerDatabaseName(prefix, project, poolId);
  await withTemplateLock(async (admin) => {
    const existing = await describeDb(admin, name);
    if (existing?.fingerprint === digest) return;
    if ((await describeDb(admin, template))?.fingerprint !== digest)
      throw new Error("Test schema changed during this run");
    if (existing) await admin`DROP DATABASE ${admin(name)}`;
    await createWorkerDatabase(admin, name, digest);
  });
  return urlFor(name);
}

/**
 * Provision worker databases 1..count once in globalSetup so individual test files never open
 * an admin connection or contend on the template advisory lock during execution.
 */
export async function prepareWorkerUrls(
  project: string,
  count: number,
  digest: string,
): Promise<Record<string, string>> {
  const urls: Record<string, string> = {};
  await withTemplateLock(async (admin) => {
    if ((await describeDb(admin, template))?.fingerprint !== digest)
      throw new Error("Test schema changed during this run");
    for (let id = 1; id <= count; id += 1) {
      const poolId = String(id);
      const name = workerDatabaseName(prefix, project, poolId);
      const existing = await describeDb(admin, name);
      if (existing?.fingerprint !== digest) {
        if (existing) await admin`DROP DATABASE ${admin(name)}`;
        await createWorkerDatabase(admin, name, digest);
      }
      urls[poolId] = urlFor(name);
    }
  });
  return urls;
}

export async function cleanWorktreeDatabases() {
  if (container) throw new Error("Cleanup is for local worktrees");
  const admin = adminConnection();
  try {
    for (const project of projects.keys()) await lockProject(admin, project);
    await admin`SELECT pg_advisory_lock(hashtext(${template}))`;
    const workers =
      await admin`SELECT datname FROM pg_database WHERE datname ~ ${workerDatabasePattern(prefix)}`;
    for (const { datname } of workers) await admin`DROP DATABASE ${admin(datname)}`;
    if (await describeDb(admin, template)) {
      await admin`ALTER DATABASE ${admin(template)} IS_TEMPLATE false`;
      await admin`DROP DATABASE ${admin(template)}`;
    }
  } finally {
    await admin.end();
  }
}
