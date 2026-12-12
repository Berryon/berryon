import { expect, it } from "vitest";
import { createTestProject, createTestUser } from "../test/setup";
import { seedAgentRun } from "./admin-agent-conversations.test-helpers";
import { healthOverview } from "./agent-health-read";
import { flagHealthRun } from "./agent-health-write";

it("assigns UTC boundaries once, including the first instant and excluding the end", async () => {
  const { id: userId } = await createTestUser();
  const { id: projectId } = await createTestProject(userId);
  const start = Date.UTC(2026, 0, 1);
  for (const offset of [-1, 0, 2 * 3600000, 86400000 - 1, 86400000]) {
    const run = await seedAgentRun({ userId, projectId, createdAt: new Date(start + offset) });
    await flagHealthRun(run.id, "delivery", "admin");
  }
  const summary = await healthOverview({
    to: new Date(start + 86400000).toISOString(),
    days: 1,
    page: 1,
    bucket: 0,
  });
  expect(summary).toMatchObject({ total: 3, flagged: 3, matches: 1, users: 1 });
  expect(summary.buckets.map((b) => b.flagged)).toEqual([1, 1, 0, 0, 0, 0, 0, 0, 0, 0, 0, 1]);
  expect(summary.issues[0].count).toBe(5);
});
