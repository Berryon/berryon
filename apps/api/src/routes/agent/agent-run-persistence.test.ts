import { and, eq, sql } from "drizzle-orm";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { getDb } from "../../db";
import { agentEvents, agentMessages, agentRuns } from "../../db/schema";
import { cleanupDatabase, createTestProject, createTestUser } from "../../test/setup";
import { startAgentRun } from "./agent-run-persistence";

const FORCED_FAILURE_MODEL = "test-force-agent-run-start-failure";

async function installRunFailureTrigger() {
  await removeRunFailureTrigger();
  const database = getDb();
  await database.execute(sql`
    CREATE OR REPLACE FUNCTION test_fail_agent_run_start()
    RETURNS trigger AS $$
    BEGIN
      IF NEW.model = 'test-force-agent-run-start-failure' THEN
        RAISE EXCEPTION 'forced agent run start failure';
      END IF;
      RETURN NEW;
    END;
    $$ LANGUAGE plpgsql
  `);
  await database.execute(sql`
    CREATE TRIGGER test_fail_agent_run_start_trigger
    BEFORE INSERT ON "agent_runs"
    FOR EACH ROW EXECUTE FUNCTION test_fail_agent_run_start()
  `);
}

async function removeRunFailureTrigger() {
  const database = getDb();
  const [state] = (await database.execute(sql`
    SELECT
      EXISTS (
        SELECT 1 FROM pg_trigger
        WHERE tgname = 'test_fail_agent_run_start_trigger'
          AND tgrelid = 'agent_runs'::regclass
      ) AS has_trigger,
      to_regprocedure('test_fail_agent_run_start()') IS NOT NULL AS has_function
  `)) as unknown as Array<{ has_trigger: boolean; has_function: boolean }>;

  if (state.has_trigger) {
    await database.execute(sql`
      DROP TRIGGER test_fail_agent_run_start_trigger ON "agent_runs"
    `);
  }
  if (state.has_function) {
    await database.execute(sql`DROP FUNCTION test_fail_agent_run_start()`);
  }
}

describe("startAgentRun", () => {
  let projectId = "";
  let userId = "";

  beforeEach(async () => {
    await cleanupDatabase();
    const user = await createTestUser();
    const project = await createTestProject(user.id);
    userId = user.id;
    projectId = project.id;
    await installRunFailureTrigger();
  });

  afterEach(async () => {
    await removeRunFailureTrigger();
  });

  it("rolls back the user message when run creation fails", async () => {
    await expect(
      startAgentRun({
        projectId,
        userId,
        model: FORCED_FAILURE_MODEL,
        selectedSkillId: null,
        userMessage: {
          text: "Persist this atomically",
          content: [{ type: "text", content: "Persist this atomically" }],
        },
      }),
    ).rejects.toThrow("forced agent run start failure");

    const database = getDb();
    const scope = and(eq(agentMessages.projectId, projectId), eq(agentMessages.userId, userId));
    const [messages, runs, events] = await Promise.all([
      database.select().from(agentMessages).where(scope),
      database
        .select()
        .from(agentRuns)
        .where(and(eq(agentRuns.projectId, projectId), eq(agentRuns.userId, userId))),
      database
        .select()
        .from(agentEvents)
        .where(and(eq(agentEvents.projectId, projectId), eq(agentEvents.userId, userId))),
    ]);

    expect({
      messageCount: messages.length,
      runCount: runs.length,
      eventCount: events.length,
    }).toEqual({ messageCount: 0, runCount: 0, eventCount: 0 });
  });
});
