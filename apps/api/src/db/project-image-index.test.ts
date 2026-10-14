import { readFileSync } from "node:fs";
import { desc, eq, sql } from "drizzle-orm";
import { expect, it } from "vitest";
import { createTestUser } from "../test/setup";
import { db } from "./index";
import { aiImages } from "./schema";

const migration = readFileSync(
  new URL("../../drizzle/0043_ai_images_project_created_index.sql", import.meta.url),
  "utf8",
);
type Plan = {
  "Node Type": string;
  "Index Name"?: string;
  Plans?: Plan[];
};
function nodes(plan: Plan): Plan[] {
  return [plan, ...(plan.Plans ?? []).flatMap(nodes)];
}

it("uses the project-created index without sorting for latest and recent project images", async () => {
  const owner = await createTestUser();
  await db.transaction(async (tx) => {
    // Match the observed table scale, including rows the existing partial media index excludes.
    const projects = await tx.execute<{ id: string }>(sql`
      INSERT INTO projects (user_id, name)
      SELECT ${owner.id}, 'Image plan project ' || n FROM generate_series(1, 120) n
      RETURNING id
    `);
    await tx.execute(sql`
      INSERT INTO ai_images (project_id, user_id, r2_key, r2_url, width, height, file_size, status, created_at)
      SELECT p.id, ${owner.id}, 'index-plan/' || p.id || '/' || n,
        CASE WHEN n % 2 = 0 THEN '' ELSE 'https://example.org/image.png' END,
        100, 100, 100, CASE WHEN n % 2 = 0 THEN 'failed' ELSE 'completed' END,
        TIMESTAMPTZ '2026-01-01 00:00:00+00' + n * INTERVAL '1 second'
      FROM projects p CROSS JOIN generate_series(1, 100) n
      WHERE p.user_id = ${owner.id}
    `);
    await tx.execute(sql`ANALYZE ai_images`);
    const queries = [
      tx
        .select({
          id: aiImages.id,
          r2Url: aiImages.r2Url,
          mediaType: aiImages.mediaType,
          width: aiImages.width,
          height: aiImages.height,
        })
        .from(aiImages)
        .where(eq(aiImages.projectId, projects[0].id))
        .orderBy(desc(aiImages.createdAt))
        .limit(1),
      tx
        .select()
        .from(aiImages)
        .where(eq(aiImages.projectId, projects[0].id))
        .orderBy(desc(aiImages.createdAt))
        .limit(50),
    ];
    // The index change and fixtures roll back together if any assertion fails.
    await tx.execute(sql`DROP INDEX ai_images_project_created_idx`);
    for (const query of queries) {
      const [result] = await tx.execute<{ "QUERY PLAN": { Plan: Plan }[] }>(
        sql`EXPLAIN (FORMAT JSON) ${query}`,
      );
      const plan = nodes(result["QUERY PLAN"][0].Plan);
      expect(plan.some((node) => node["Node Type"] === "Seq Scan")).toBe(true);
      expect(plan.some((node) => node["Node Type"] === "Sort")).toBe(true);
    }
    const before = await Promise.all(queries);
    await tx.execute(sql.raw(migration));
    for (const query of queries) {
      const [result] = await tx.execute<{ "QUERY PLAN": { Plan: Plan }[] }>(
        sql`EXPLAIN (FORMAT JSON) ${query}`,
      );
      const plan = nodes(result["QUERY PLAN"][0].Plan);
      expect(
        plan.some(
          (node) =>
            node["Node Type"] === "Index Scan" &&
            node["Index Name"] === "ai_images_project_created_idx",
        ),
      ).toBe(true);
      expect(plan.some((node) => node["Node Type"].includes("Sort"))).toBe(false);
    }
    expect(await Promise.all(queries)).toEqual(before);
    expect(before[0]).toHaveLength(1);
    expect(before[1]).toHaveLength(50);
    expect(before[0][0].r2Url).toBe("");
  });
});
