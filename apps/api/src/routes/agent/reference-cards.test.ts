import { randomUUID } from "node:crypto";
import { readFile } from "node:fs/promises";
import { sql } from "drizzle-orm";
import { afterAll, expect, it } from "vitest";
import { closeDatabase, db } from "../../db";
import { mediaUploads, projects, user } from "../../db/schema";
import { fileName } from "./project-files";
import { handleSaveReferenceCard, readReferenceCopy, writeReferenceCard } from "./reference-cards";
import type { EmitActionContext } from "./tool-execution";

afterAll(closeDatabase);

it("creates and replaces one owned card, checks the resource project and rejects stale revisions", async () => {
  const rollback = new Error("roll back this fixture");
  try {
    await db.transaction(async (tx) => {
      // Exercise the reviewed DDL in a temporary namespace, including on databases
      // where this branch's migration has not been installed.
      const namespace = sql.identifier(`card_test_${randomUUID()}`);
      await tx.execute(sql`CREATE SCHEMA ${namespace}`);
      await tx.execute(sql`SET LOCAL search_path TO ${namespace}, public`);
      const migration = await readFile(
        new URL("../../../drizzle/0064_project_agent_files.sql", import.meta.url),
        "utf8",
      );
      for (const statement of migration.split("--> statement-breakpoint"))
        await tx.execute(sql.raw(statement));
      const userId = randomUUID();
      await tx
        .insert(user)
        .values({ id: userId, name: "Card test", email: `${userId}@example.com` });
      const [project, foreign] = await tx
        .insert(projects)
        .values([
          { userId, name: "Design" },
          { userId, name: "Another" },
        ])
        .returning({ id: projects.id });
      const ctx = { userId, projectId: project.id, runId: randomUUID() };
      const key = `projects/${project.id}/ribbon.png`;
      const otherKey = `uploads/${randomUUID()}`;
      await tx.insert(mediaUploads).values({
        userId,
        projectId: foreign.id,
        r2Key: otherKey,
        stagingKey: otherKey,
        filename: "test.png",
        purpose: "canvas",
        mimeType: "image/png",
        declaredSize: 10,
      });
      const card = {
        referenceId: "shape:a/b",
        what: "Ribbon",
        role: "color",
        use: "Borrow blue",
        source: "agent_inferred",
      } as const;
      const path = `/references/${fileName(card.referenceId)}.md`;
      expect(
        await writeReferenceCard(tx, { ...ctx, userId: randomUUID() }, key, card),
      ).toHaveProperty("error");
      expect(await writeReferenceCard(tx, ctx, otherKey, card)).toHaveProperty("error");
      expect(await writeReferenceCard(tx, ctx, key, card, 1)).toHaveProperty("error");
      expect(await writeReferenceCard(tx, ctx, key, card)).toEqual({ path, revision: 1 });
      expect(await writeReferenceCard(tx, ctx, key, card)).toMatchObject({ currentRevision: 1 });
      expect(await writeReferenceCard(tx, ctx, key, { ...card, role: "style" }, 1)).toEqual({
        path,
        revision: 2,
      });
      expect(await writeReferenceCard(tx, ctx, key, card, 1)).toMatchObject({ currentRevision: 2 });
      expect(
        await tx.execute(
          sql`select revision, content->>'role' as role, created_by_run_id from project_agent_files`,
        ),
      ).toMatchObject([{ revision: 2, role: "style", created_by_run_id: ctx.runId }]);
      const read = (owner = userId, ids: string[] = [card.referenceId]) =>
        readReferenceCopy(project.id, owner, ids, tx);
      expect(await read()).toEqual([]);
      const chosen = { ...card, source: "user_stated" as const };
      await writeReferenceCard(tx, ctx, key, chosen, 2);
      const [evidence] = await read();
      expect(JSON.parse(evidence)).toMatchObject({
        describes: "Ribbon",
        intendedUse: "Borrow blue",
        role: "color",
      });
      expect(await read(randomUUID())).toEqual([]);
      expect(await read(userId, ["shape:other"])).toEqual([]);
      await writeReferenceCard(tx, ctx, key, { ...chosen, role: "negative" }, 3);
      expect(await read()).toEqual([]);
      throw rollback;
    });
  } catch (error) {
    if (error !== rollback) throw error;
  }
});

it("rejects unknown IDs, another project's image URL and media the account cannot access", async () => {
  const projectId = randomUUID();
  const userId = randomUUID();
  const referenceId = `composer:${randomUUID()}`;
  const input = {
    referenceId,
    what: "Ribbon",
    use: "Match the color",
    source: "user_stated",
    role: "color",
  };
  for (const [id, url] of [
    ["absent", "https://img.berryon.ai/unknown.png"],
    [referenceId, `https://img.berryon.ai/projects/${randomUUID()}/image.png`],
    [referenceId, `https://img.berryon.ai/projects/${projectId}/${randomUUID()}.png`],
  ]) {
    const ctx = {
      runId: randomUUID(),
      projectId,
      userId,
      toolResultTexts: [],
      taskSummaries: [],
      aiService: {} as EmitActionContext["aiService"],
      referenceCatalog: [
        { id, url, label: "Ribbon", source: "attached" as const, currentTurn: true },
      ],
    };
    const result = await handleSaveReferenceCard(
      { name: "save_reference_card", toolUseId: "call", input },
      { writeSSE: async () => {} },
      ctx,
    );
    expect(result.status).toBe("error");
    expect(ctx.toolResultTexts).toMatchObject([
      { toolCallId: "call", text: expect.stringContaining("could not be saved") },
    ]);
  }
});
