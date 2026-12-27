import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { sql } from "drizzle-orm";
import { afterEach, describe, expect, it } from "vitest";
import { backfillPendingProjectEditorTypes } from "./backfill-project-editor-types";
import {
  createPgliteDatabase,
  createPgliteMastraDbClient,
  createPgliteSqlTag,
  normalizePgliteExecuteResult,
  runPgliteMigrations,
} from "./pglite-driver";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const migrationsFolder = path.resolve(__dirname, "../../drizzle");

describe("pglite-driver", () => {
  const tempDirs: string[] = [];

  afterEach(() => {
    for (const dir of tempDirs.splice(0)) {
      rmSync(dir, { recursive: true, force: true });
    }
  });

  it("normalizes PGlite results into array-like rows preserving .rows", () => {
    const res = normalizePgliteExecuteResult({
      rows: [{ id: "1" }, { id: "2" }],
      fields: [],
      affectedRows: 2,
    });
    expect(Array.isArray(res)).toBe(true);
    expect(res[0]).toEqual({ id: "1" });
    expect(res.length).toBe(2);
    expect(res.rows).toEqual([{ id: "1" }, { id: "2" }]);
  });

  it("applies all Drizzle migrations, supports array-like execute(), and persists across reopen", async () => {
    const dataDir = mkdtempSync(path.join(tmpdir(), "berryon-pglite-"));
    tempDirs.push(dataDir);

    const first = await createPgliteDatabase(dataDir);
    const mig1 = await runPgliteMigrations(first.client, migrationsFolder);
    expect(mig1.applied).toBeGreaterThan(60);

    const [row] = (await first.db.execute(sql`SELECT 42::int AS answer`)) as unknown as Array<{
      answer: number;
    }>;
    expect(row?.answer).toBe(42);

    await first.db.transaction(async (tx) => {
      const [txRow] = (await tx.execute(sql`SELECT 'ok'::text AS status`)) as unknown as Array<{
        status: string;
      }>;
      expect(txRow?.status).toBe("ok");

      expect(() => first.db.execute(sql`SELECT 1`)).toThrow(/deadlock guard/);
      expect(() => first.db.select()).toThrow(/deadlock guard/);

      await tx.transaction(async (nested) => {
        const [nestedRow] = (await nested.execute(
          sql`SELECT 'nested'::text AS status`,
        )) as unknown as Array<{ status: string }>;
        expect(nestedRow?.status).toBe("nested");
      });
    });

    const mastraClient = createPgliteMastraDbClient(first.client);
    const ping = await mastraClient.one<{ n: number }>("SELECT 7::int AS n");
    expect(ping.n).toBe(7);

    await first.client.exec("CREATE TEMP TABLE rowcount_probe (id int PRIMARY KEY, label text)");
    await first.client.exec("INSERT INTO rowcount_probe VALUES (1, 'a')");
    const updateRes = await mastraClient.query(
      "UPDATE rowcount_probe SET label = 'b' WHERE id = 1",
    );
    expect(updateRes.rowCount).toBe(1);

    await first.client.close();

    const second = await createPgliteDatabase(dataDir);
    const mig2 = await runPgliteMigrations(second.client, migrationsFolder);
    expect(mig2.applied).toBe(0);
    expect(mig2.skipped).toBe(mig1.applied);
    await second.client.close();
  });

  it("backfills pending project editor types through the PGlite sql tag", async () => {
    const { client } = await createPgliteDatabase();
    await runPgliteMigrations(client, migrationsFolder);
    await client.exec(`
      INSERT INTO "user" (id, name, email, email_verified, created_at, updated_at)
      VALUES ('u1', 'Test', 'u1@example.test', true, now(), now());
      INSERT INTO projects (user_id, name, canvas_data) VALUES
        ('u1', 'flow', '{"format":"berryon-node-flow"}'),
        ('u1', 'canvas', '{}'),
        ('u1', 'other', '{}');
      UPDATE projects SET editor_type = 'pending';
    `);

    const result = await backfillPendingProjectEditorTypes(createPgliteSqlTag(client), 2);

    expect(result).toEqual({ batches: 2, updated: 3 });
    const rows = await client.query<{ name: string; editor_type: string }>(
      "SELECT name, editor_type FROM projects ORDER BY name",
    );
    expect(rows.rows).toEqual([
      { name: "canvas", editor_type: "canvas" },
      { name: "flow", editor_type: "flow" },
      { name: "other", editor_type: "canvas" },
    ]);
    await client.close();
  });
});
