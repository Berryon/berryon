import { randomUUID } from "node:crypto";
import type { AgentSkillSnapshot } from "@repo/shared";
import { and, eq } from "drizzle-orm";
import { beforeEach, describe, expect, it } from "vitest";
import { getDb } from "../../db";
import { agentRuns, generationTasks } from "../../db/schema";
import { cleanupDatabase, createTestProject, createTestUser } from "../../test/setup";
import { loadAgentSkillVersion, loadSkillForSource, recordAgentSkillUsage } from "./skill-history";
import { getProductSkillDefinition } from "./skill-registry";

const sourceUrl = "https://cdn.example/source.png";

async function createRun(userId: string, projectId: string, snapshot?: AgentSkillSnapshot) {
  const [run] = await getDb()
    .insert(agentRuns)
    .values({
      userId,
      projectId,
      model: "history-test",
      skillSnapshot: snapshot,
      selectedSkillId: snapshot?.id,
    })
    .returning({ id: agentRuns.id });
  return run.id;
}

async function createTask(userId: string, projectId: string, runId: string, url = sourceUrl) {
  await getDb()
    .insert(generationTasks)
    .values({
      userId,
      projectId,
      type: "image_generate",
      source: "agent",
      status: "succeeded",
      requestPayload: {
        metadata: { agent: { runId, toolCallId: "tool-1", toolName: "generate_image" } },
      } as never,
      provider: "apimart",
      providerModel: "test-model",
      results: [{ mediaId: randomUUID(), url, mediaType: "image", width: 1, height: 1 }],
    });
}

describe("skill history", () => {
  beforeEach(() => cleanupDatabase());

  it("restores the persisted old snapshot and rejects mixed or multiple sources", async () => {
    const owner = await createTestUser();
    const project = await createTestProject(owner.id);
    const official = getProductSkillDefinition("photo-to-crayon")!;
    const oldSnapshot = {
      ...official,
      version: "old-version",
      recipe: { ...official.recipe, prompt: "old prompt" },
    };
    const runId = await createRun(owner.id, project.id, oldSnapshot);
    await createTask(owner.id, project.id, runId);

    expect(await loadSkillForSource(project.id, owner.id, [sourceUrl])).toEqual(oldSnapshot);
    expect(await loadAgentSkillVersion(project.id, owner.id, official.id, "old-version")).toEqual(
      oldSnapshot,
    );
    expect(
      await loadAgentSkillVersion(project.id, "another-user", official.id, "old-version"),
    ).toBeUndefined();
    expect(
      await loadSkillForSource(project.id, owner.id, ["https://cdn.example/unknown.png"]),
    ).toBeUndefined();
    expect(
      await loadSkillForSource(project.id, owner.id, [sourceUrl, "https://cdn.example/other.png"]),
    ).toBeUndefined();

    const secondRunId = await createRun(owner.id, project.id, {
      ...official,
      version: "new-version",
    });
    await createTask(owner.id, project.id, secondRunId);
    expect(await loadSkillForSource(project.id, owner.id, [sourceUrl])).toBeUndefined();
  });

  it("enforces project and user isolation and records only the first official snapshot", async () => {
    const owner = await createTestUser();
    const otherUser = await createTestUser();
    const project = await createTestProject(owner.id);
    const otherProject = await createTestProject(otherUser.id);
    const official = getProductSkillDefinition("photo-to-crayon")!;
    const runId = await createRun(owner.id, project.id);
    await createTask(otherUser.id, otherProject.id, runId);
    expect(await loadSkillForSource(project.id, owner.id, [sourceUrl])).toBeUndefined();

    const ownRunId = await createRun(owner.id, project.id);
    const first = { ...official, version: "first" };
    const second = { ...official, version: "second" };
    await recordAgentSkillUsage(ownRunId, owner.id, first);
    await expect(recordAgentSkillUsage(ownRunId, owner.id, second)).rejects.toThrow(
      "different Skill version",
    );
    const [run] = await getDb()
      .select({ snapshot: agentRuns.skillSnapshot })
      .from(agentRuns)
      .where(and(eq(agentRuns.id, ownRunId), eq(agentRuns.userId, owner.id)));
    expect(run.snapshot).toEqual(first);
  });
});
