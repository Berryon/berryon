import { randomUUID } from "node:crypto";
import { and, asc, eq, sql } from "drizzle-orm";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { getDb } from "../../db";
import { agentEvents, agentMessages, agentRuns } from "../../db/schema";
import { createTestProject, createTestUser } from "../../test/setup";
import { failAgentRun, finalizeAgentRun, startAgentRun } from "./agent-run-persistence";

const FORCED_FAILURE_MODEL = "test-force-agent-run-start-failure";
const FINALIZATION_FAILURE_MODEL = "test-force-agent-run-finalization-failure";
const FINALIZATION_FAILURE = "forced agent run finalization failure";

async function installPersistenceFailureTriggers() {
  await removePersistenceFailureTriggers();
  const database = getDb();
  await database.execute(sql`
    CREATE OR REPLACE FUNCTION test_fail_agent_run_persistence()
    RETURNS trigger AS $$
    BEGIN
      IF TG_OP = 'INSERT' AND NEW.model = 'test-force-agent-run-start-failure' THEN
        RAISE EXCEPTION 'forced agent run start failure';
      END IF;
      IF TG_OP = 'UPDATE'
        AND NEW.model = 'test-force-agent-run-finalization-failure'
        AND NEW.assistant_message_id IS NOT NULL THEN
        RAISE EXCEPTION 'forced agent run finalization failure';
      END IF;
      RETURN NEW;
    END;
    $$ LANGUAGE plpgsql
  `);
  await database.execute(sql`
    CREATE TRIGGER test_fail_agent_run_start_trigger
    BEFORE INSERT ON "agent_runs"
    FOR EACH ROW EXECUTE FUNCTION test_fail_agent_run_persistence()
  `);
  await database.execute(sql`
    CREATE TRIGGER test_fail_agent_run_finalization_trigger
    BEFORE UPDATE OF "assistant_message_id" ON "agent_runs"
    FOR EACH ROW
    WHEN (NEW."assistant_message_id" IS NOT NULL)
    EXECUTE FUNCTION test_fail_agent_run_persistence()
  `);
}

async function removePersistenceFailureTriggers() {
  const database = getDb();
  const [state] = (await database.execute(sql`
    SELECT
      EXISTS (
        SELECT 1 FROM pg_trigger
        WHERE tgname = 'test_fail_agent_run_start_trigger'
          AND tgrelid = 'agent_runs'::regclass
      ) AS has_start_trigger,
      EXISTS (
        SELECT 1 FROM pg_trigger
        WHERE tgname = 'test_fail_agent_run_finalization_trigger'
          AND tgrelid = 'agent_runs'::regclass
      ) AS has_finalization_trigger,
      to_regprocedure('test_fail_agent_run_persistence()') IS NOT NULL AS has_function
  `)) as unknown as Array<{
    has_start_trigger: boolean;
    has_finalization_trigger: boolean;
    has_function: boolean;
  }>;

  if (state.has_start_trigger) {
    await database.execute(sql`DROP TRIGGER test_fail_agent_run_start_trigger ON "agent_runs"`);
  }
  if (state.has_finalization_trigger) {
    await database.execute(
      sql`DROP TRIGGER test_fail_agent_run_finalization_trigger ON "agent_runs"`,
    );
  }
  if (state.has_function) {
    await database.execute(sql`DROP FUNCTION test_fail_agent_run_persistence()`);
  }
}

describe("startAgentRun", () => {
  let projectId = "";
  let userId = "";

  beforeEach(async () => {
    const user = await createTestUser();
    const project = await createTestProject(user.id);
    userId = user.id;
    projectId = project.id;
    await installPersistenceFailureTriggers();
  });

  afterEach(async () => {
    await removePersistenceFailureTriggers();
  });

  it("records the deployed SHA, skipping malformed release metadata", async () => {
    vi.stubEnv("SENTRY_RELEASE", "invalid release");
    vi.stubEnv("RAILWAY_GIT_COMMIT_SHA", "ABCDEF0");
    try {
      const { runId } = await startAgentRun({
        projectId,
        userId,
        model: "test",
        selectedSkillId: null,
        userMessage: { text: "test", content: [{ type: "text", content: "test" }] },
      });
      const [run] = await getDb().select().from(agentRuns).where(eq(agentRuns.id, runId));
      expect(run.releaseVersion).toBe("abcdef0");
    } finally {
      vi.unstubAllEnvs();
    }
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
    ).rejects.toMatchObject({
      cause: expect.objectContaining({ message: "forced agent run start failure" }),
    });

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

  it("persists the HTTP request ID on the Agent run", async () => {
    const { runId } = await startAgentRun({
      projectId,
      userId,
      model: "test-model",
      requestId: "request-123",
      selectedSkillId: null,
      userMessage: {
        text: "Trace this request",
        content: [{ type: "text", content: "Trace this request" }],
      },
    });

    const [run] = await getDb()
      .select({ requestId: agentRuns.requestId })
      .from(agentRuns)
      .where(eq(agentRuns.id, runId));
    expect(run.requestId).toBe("request-123");
  });

  it("deduplicates concurrent submissions within the user and project scope", async () => {
    const clientSubmissionId = randomUUID();
    const input = {
      projectId,
      userId,
      model: "dedupe-model",
      clientSubmissionId,
      selectedSkillId: null,
      userMessage: {
        text: "Submit once",
        content: [{ type: "text" as const, content: "Submit once" }],
      },
    };

    const results = await Promise.all([startAgentRun(input), startAgentRun(input)]);
    expect(new Set(results.map((result) => result.runId)).size).toBe(1);
    expect(results.map((result) => result.duplicate).sort()).toEqual([false, true]);

    const rows = await getDb()
      .select({ runId: agentRuns.id, userMessageId: agentRuns.userMessageId })
      .from(agentRuns)
      .where(and(eq(agentRuns.projectId, projectId), eq(agentRuns.userId, userId)));
    expect(rows).toHaveLength(1);
    expect(rows[0]?.userMessageId).toBe(results[0].userMessageId);
    expect(
      await getDb().select().from(agentMessages).where(eq(agentMessages.projectId, projectId)),
    ).toHaveLength(1);
  });

  it("persists the server skill snapshot with the first submission", async () => {
    const skillSnapshot = {
      id: "photo-to-crayon",
      title: "Crayon Drawing",
      description: "A tested drawing effect",
      version: "old-version",
      instructions: "Use the saved recipe.",
      references: { "recipe.md": "old recipe" },
      recipe: {
        prompt: "old prompt",
        promptSlug: "photo-to-crayon",
        model: "seedream",
        aspectRatio: "1:1",
      },
    } as const;
    const result = await startAgentRun({
      projectId,
      userId,
      model: "snapshot-model",
      selectedSkillId: skillSnapshot.id,
      skillSnapshot,
      userMessage: { text: "Use crayon", content: [{ type: "text", content: "Use crayon" }] },
    });

    const [run] = await getDb()
      .select({ skillSnapshot: agentRuns.skillSnapshot })
      .from(agentRuns)
      .where(eq(agentRuns.id, result.runId));
    expect(run.skillSnapshot).toEqual(skillSnapshot);
  });

  it("expires stale running attempts before starting a new run", async () => {
    const [staleRun, freshRun] = await getDb()
      .insert(agentRuns)
      .values([
        {
          projectId,
          userId,
          model: "stale-model",
          updatedAt: new Date(Date.now() - 180_000),
        },
        { projectId, userId, model: "fresh-model" },
      ])
      .returning({ id: agentRuns.id });

    await startAgentRun({
      projectId,
      userId,
      model: "new-model",
      selectedSkillId: null,
      userMessage: {
        text: "Start after cleanup",
        content: [{ type: "text", content: "Start after cleanup" }],
      },
    });

    const runs = await getDb()
      .select({ id: agentRuns.id, status: agentRuns.status })
      .from(agentRuns)
      .where(and(eq(agentRuns.projectId, projectId), eq(agentRuns.userId, userId)));
    expect(runs.find((run) => run.id === staleRun.id)?.status).toBe("failed");
    expect(runs.find((run) => run.id === freshRun.id)?.status).toBe("running");
    const staleEvents = await getDb()
      .select({ type: agentEvents.type, payload: agentEvents.payload })
      .from(agentEvents)
      .where(eq(agentEvents.runId, staleRun.id));
    expect(staleEvents).toEqual([
      expect.objectContaining({
        type: "error",
        payload: expect.objectContaining({ retryable: true }),
      }),
    ]);
  });
});

describe("finalizeAgentRun", () => {
  let projectId = "";
  let userId = "";
  let runId = "";

  beforeEach(async () => {
    const user = await createTestUser();
    const project = await createTestProject(user.id);
    userId = user.id;
    projectId = project.id;
    const [run] = await getDb()
      .insert(agentRuns)
      .values({ projectId, userId, model: FINALIZATION_FAILURE_MODEL })
      .returning({ id: agentRuns.id });
    runId = run.id;
    await installPersistenceFailureTriggers();
  });

  afterEach(async () => {
    await removePersistenceFailureTriggers();
  });

  it("propagates database failures and rolls back the assistant message", async () => {
    await expect(
      finalizeAgentRun({
        runId,
        projectId,
        userId,
        status: "completed",
        assistantSegments: [{ type: "text", content: "Keep this atomic" }],
      }),
    ).rejects.toMatchObject({
      cause: expect.objectContaining({ message: FINALIZATION_FAILURE }),
    });

    const database = getDb();
    const [run, assistantMessages] = await Promise.all([
      database
        .select({ status: agentRuns.status, assistantMessageId: agentRuns.assistantMessageId })
        .from(agentRuns)
        .where(eq(agentRuns.id, runId)),
      database
        .select({ id: agentMessages.id })
        .from(agentMessages)
        .where(and(eq(agentMessages.projectId, projectId), eq(agentMessages.role, "assistant"))),
    ]);

    expect(run).toEqual([{ status: "running", assistantMessageId: null }]);
    expect(assistantMessages).toHaveLength(0);
  });

  it("keeps the failure trigger isolated from unrelated runs", async () => {
    const [unrelatedRun] = await getDb()
      .insert(agentRuns)
      .values({ projectId, userId, model: "unrelated-model" })
      .returning({ id: agentRuns.id });

    await expect(
      finalizeAgentRun({
        runId: unrelatedRun.id,
        projectId,
        userId,
        status: "completed",
        assistantSegments: [{ type: "text", content: "Finalize normally" }],
      }),
    ).resolves.toMatchObject({ status: "finalized" });

    const [run] = await getDb()
      .select({ status: agentRuns.status, assistantMessageId: agentRuns.assistantMessageId })
      .from(agentRuns)
      .where(eq(agentRuns.id, unrelatedRun.id));
    expect(run.status).toBe("completed");
    expect(run.assistantMessageId).not.toBeNull();
  });

  it("persists a failed assistant response with the run", async () => {
    const [failedRun] = await getDb()
      .insert(agentRuns)
      .values({ projectId, userId, model: "failed-response-model" })
      .returning({ id: agentRuns.id });

    await expect(
      failAgentRun({
        runId: failedRun.id,
        projectId,
        userId,
        message: "Canvas action failed",
        assistantSegments: [
          { type: "text", content: "I couldn't update the canvas." },
          { type: "text", content: "Error: Canvas action failed" },
        ],
      }),
    ).resolves.toEqual({ status: "failed" });

    const [run, messages, events] = await Promise.all([
      getDb()
        .select({ status: agentRuns.status, assistantMessageId: agentRuns.assistantMessageId })
        .from(agentRuns)
        .where(eq(agentRuns.id, failedRun.id)),
      getDb()
        .select({ content: agentMessages.content })
        .from(agentMessages)
        .where(eq(agentMessages.role, "assistant")),
      getDb()
        .select({ type: agentEvents.type, payload: agentEvents.payload })
        .from(agentEvents)
        .where(eq(agentEvents.runId, failedRun.id))
        .orderBy(asc(agentEvents.sequence)),
    ]);

    expect(run).toEqual([{ status: "failed", assistantMessageId: expect.any(String) }]);
    expect(messages).toEqual([
      {
        content: [
          { type: "text", content: "I couldn't update the canvas." },
          { type: "text", content: "Error: Canvas action failed" },
        ],
      },
    ]);
    expect(events).toEqual([
      {
        type: "text_segment",
        payload: { role: "assistant", text: "Error: Canvas action failed" },
      },
      {
        type: "error",
        payload: { message: "Canvas action failed", retryable: true },
      },
    ]);
  });

  it("persists the assistant message after its linked user message despite clock skew", async () => {
    const userCreatedAt = new Date(Date.now() + 60_000);
    const [userMessage] = await getDb()
      .insert(agentMessages)
      .values({
        projectId,
        userId,
        role: "user",
        content: [{ type: "text", content: "Future-dated user message" }],
        createdAt: userCreatedAt,
      })
      .returning({ id: agentMessages.id });
    const [orderedRun] = await getDb()
      .insert(agentRuns)
      .values({
        projectId,
        userId,
        model: "clock-skew-test-model",
        userMessageId: userMessage.id,
      })
      .returning({ id: agentRuns.id });

    const result = await finalizeAgentRun({
      runId: orderedRun.id,
      projectId,
      userId,
      status: "completed",
      assistantSegments: [{ type: "text", content: "Ordered assistant message" }],
    });
    expect(result.status).toBe("finalized");

    const [assistantMessage] = await getDb()
      .select({ createdAt: agentMessages.createdAt })
      .from(agentMessages)
      .where(eq(agentMessages.id, result.status === "finalized" ? result.assistantMessageId! : ""));

    expect(assistantMessage.createdAt.getTime()).toBeGreaterThan(userCreatedAt.getTime());
  });
});
