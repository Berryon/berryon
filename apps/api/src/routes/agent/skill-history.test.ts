import type { AgentSkillSnapshot } from "@repo/shared";
import { and, eq } from "drizzle-orm";
import { describe, expect, it } from "vitest";
import { getDb } from "../../db";
import { agentRuns } from "../../db/schema";
import { createTestProject, createTestUser } from "../../test/setup";
import { loadAgentSkillVersion, recordAgentSkillUsage } from "./skill-history";
import { getProductSkillDefinition } from "./skill-registry";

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

describe("skill history", () => {
  it("resolves a captured current version before it has been used, without replacing unknown versions", async () => {
    const owner = await createTestUser();
    const project = await createTestProject(owner.id);
    const official = getProductSkillDefinition("photo-to-crayon")!;
    expect(
      await loadAgentSkillVersion(project.id, owner.id, official.id, official.version),
    ).toEqual(official);
    expect(
      await loadAgentSkillVersion(project.id, owner.id, official.id, "unavailable-version"),
    ).toBeUndefined();
  });

  it("restores an explicitly requested persisted Skill version", async () => {
    const owner = await createTestUser();
    const project = await createTestProject(owner.id);
    const official = getProductSkillDefinition("photo-to-crayon")!;
    if (official.kind !== "effect") throw new Error("Expected effect fixture");
    const oldSnapshot = {
      ...official,
      version: "old-version",
      recipe: { ...official.recipe, prompt: "old prompt" },
    };
    await createRun(owner.id, project.id, oldSnapshot);
    expect(await loadAgentSkillVersion(project.id, owner.id, official.id, "old-version")).toEqual(
      oldSnapshot,
    );
    expect(
      await loadAgentSkillVersion(project.id, "another-user", official.id, "old-version"),
    ).toBeUndefined();
  });

  it("records only the first official snapshot", async () => {
    const owner = await createTestUser();
    const project = await createTestProject(owner.id);
    const official = getProductSkillDefinition("photo-to-crayon")!;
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
