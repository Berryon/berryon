import { eq, sql } from "drizzle-orm";
import { expect, it } from "vitest";
import { db } from "../db";
import { agentIssueOccurrences, agentRuns } from "../db/schema";
import { createTestProject, createTestUser } from "../test/setup";
import { seedAgentRun } from "./admin-agent-conversations.test-helpers";
import { scanAgentHealth } from "./agent-health-scan";
import { flagHealthRun } from "./agent-health-write";

it("drops stale scan evidence without erasing independent admin findings", async () => {
  const { id: userId } = await createTestUser();
  const { id: projectId } = await createTestProject(userId);
  const run = await seedAgentRun({ userId, projectId, status: "failed" });
  await scanAgentHealth();
  await flagHealthRun(run.id, "delivery", "admin");
  expect(await db.select().from(agentIssueOccurrences)).toHaveLength(2);
  await db.update(agentRuns).set({ status: "completed" }).where(eq(agentRuns.id, run.id));
  await db.execute(sql`UPDATE agent_health_cursor SET scanned_at=now()-interval '1 minute'`);
  await scanAgentHealth();
  expect(await db.select().from(agentIssueOccurrences)).toEqual([
    expect.objectContaining({ runId: run.id, source: "admin", verdict: "confirmed" }),
  ]);
});
