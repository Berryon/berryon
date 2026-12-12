import { expect, it } from "vitest";
import { db } from "../db";
import { agentIssueHistory, agentIssues } from "../db/schema";
import { createTestProject, createTestUser } from "../test/setup";
import { seedAgentRun } from "./admin-agent-conversations.test-helpers";
import { flagHealthRun, reviewHealthRun, updateHealthIssue } from "./agent-health-write";

it("rejects incomplete release records and unrelated confirmations without audit side effects", async () => {
  const { id: userId } = await createTestUser();
  const { id: projectId } = await createTestProject(userId);
  const run = await seedAgentRun({ userId, projectId, selectedSkillId: "private-name" });
  const other = await seedAgentRun({ userId, projectId });
  await flagHealthRun(run.id, "delivery", "admin");
  const [issue] = await db.select().from(agentIssues);
  expect(issue.fingerprint).toBe("delivery:run:none:none");
  const target = { issueId: issue.id, revision: issue.revision };
  expect(await reviewHealthRun({ ...target, runId: other.id, verdict: "confirmed" }, "admin")).toBe(
    "HEALTH_NOT_FOUND",
  );
  for (const deployedAt of [null, new Date(Date.now() + 60000).toISOString()]) {
    expect(
      await updateHealthIssue(
        { ...target, deployedAt, status: "pending", fixVersion: "abcdef0", pr: null },
        "admin",
      ),
    ).toBe("HEALTH_INVALID_RELEASE");
  }
  expect(await db.select().from(agentIssueHistory)).toHaveLength(1);
});
