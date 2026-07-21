import type { AgentEvent, AgentRunStatus } from "@repo/shared";
import { eq, getTableColumns, getTableName } from "drizzle-orm";
import { getTableConfig } from "drizzle-orm/pg-core";
import { describe, expect, expectTypeOf, it } from "vitest";
import { db } from "../db";
import { createTestProject, createTestUser } from "../test/setup";
import { agentEvents, agentMessages, agentRuns, agentSteps } from "./schema";

describe("agent runtime schema contract", () => {
  it("exposes agent runtime tables from the shared database schema", () => {
    expect(getTableName(agentRuns)).toBe("agent_runs");
    expect(getTableName(agentEvents)).toBe("agent_events");
    expect(getTableName(agentSteps)).toBe("agent_steps");
  });

  it("exposes a nullable assistant message link on agent runs", () => {
    const columns = getTableColumns(agentRuns);

    expect(Object.keys(columns)).toContain("assistantMessageId");
    expect(Reflect.get(columns, "assistantMessageId")?.notNull).toBe(false);
  });

  it("defines stable conversation and message-link indexes", () => {
    const indexNames = [
      ...getTableConfig(agentRuns).indexes,
      ...getTableConfig(agentMessages).indexes,
    ].map((tableIndex) => tableIndex.config.name);

    expect(indexNames).toEqual(
      expect.arrayContaining([
        "agent_runs_created_id_idx",
        "agent_runs_user_message_id_idx",
        "agent_runs_assistant_message_id_idx",
        "agent_messages_project_created_id_idx",
      ]),
    );
  });

  it("retains a run and clears its links when linked messages are deleted", async () => {
    const user = await createTestUser();
    const project = await createTestProject(user.id);
    const [userMessage, assistantMessage] = await db
      .insert(agentMessages)
      .values([
        { projectId: project.id, userId: user.id, role: "user", content: [] },
        { projectId: project.id, userId: user.id, role: "assistant", content: [] },
      ])
      .returning({ id: agentMessages.id });
    const [run] = await db
      .insert(agentRuns)
      .values({
        projectId: project.id,
        userId: user.id,
        userMessageId: userMessage.id,
        assistantMessageId: assistantMessage.id,
      })
      .returning({ id: agentRuns.id });

    await db.delete(agentMessages).where(eq(agentMessages.id, assistantMessage.id));
    const [afterAssistantDelete] = await db
      .select({
        id: agentRuns.id,
        userMessageId: agentRuns.userMessageId,
        assistantMessageId: agentRuns.assistantMessageId,
      })
      .from(agentRuns)
      .where(eq(agentRuns.id, run.id));
    expect(afterAssistantDelete).toEqual({
      id: run.id,
      userMessageId: userMessage.id,
      assistantMessageId: null,
    });

    await db.delete(agentMessages).where(eq(agentMessages.id, userMessage.id));
    const [afterBothDeletes] = await db
      .select({
        id: agentRuns.id,
        userMessageId: agentRuns.userMessageId,
        assistantMessageId: agentRuns.assistantMessageId,
      })
      .from(agentRuns)
      .where(eq(agentRuns.id, run.id));
    expect(afterBothDeletes).toEqual({ id: run.id, userMessageId: null, assistantMessageId: null });
  });

  it("keeps run, event, and step row shapes aligned with Agent Runtime v2", () => {
    type AgentRunInsert = typeof agentRuns.$inferInsert;
    type AgentRunSelect = typeof agentRuns.$inferSelect;
    type AgentEventInsert = typeof agentEvents.$inferInsert;
    type AgentEventSelect = typeof agentEvents.$inferSelect;
    type AgentStepInsert = typeof agentSteps.$inferInsert;
    type AgentStepSelect = typeof agentSteps.$inferSelect;

    expectTypeOf<AgentRunInsert["status"]>().toEqualTypeOf<AgentRunStatus | undefined>();
    expectTypeOf<AgentRunSelect["status"]>().toEqualTypeOf<AgentRunStatus>();

    expectTypeOf<AgentRunInsert>().toMatchTypeOf<{
      projectId: string;
      userId: string;
      status?: AgentRunStatus;
      userMessageId?: string | null;
      assistantMessageId?: string | null;
      selectedSkillId?: string | null;
      model?: string | null;
    }>();
    expectTypeOf<AgentRunSelect>().toMatchTypeOf<{
      id: string;
      projectId: string;
      userId: string;
      status: AgentRunStatus;
      userMessageId: string | null;
      assistantMessageId: string | null;
      selectedSkillId: string | null;
      model: string | null;
      createdAt: Date;
      updatedAt: Date;
    }>();

    expectTypeOf<AgentEventInsert>().toMatchTypeOf<{
      runId: string;
      projectId: string;
      userId: string;
      type: AgentEvent["type"];
      payload: AgentEvent["payload"];
    }>();
    expectTypeOf<AgentEventSelect>().toMatchTypeOf<{
      id: string;
      runId: string;
      projectId: string;
      userId: string;
      type: AgentEvent["type"];
      payload: AgentEvent["payload"];
      createdAt: Date;
    }>();

    expectTypeOf<AgentStepInsert>().toMatchTypeOf<{
      runId: string;
      turnIndex: number;
      provider?: string;
      model?: string | null;
      requestHash?: string | null;
      responseContent?: unknown;
      stopReason?: string | null;
      usage?: Record<string, unknown> | null;
    }>();
    expectTypeOf<AgentStepSelect>().toMatchTypeOf<{
      id: string;
      runId: string;
      turnIndex: number;
      provider: string;
      model: string | null;
      requestHash: string | null;
      responseContent: unknown;
      stopReason: string | null;
      usage: Record<string, unknown> | null;
      createdAt: Date;
    }>();
  });
});
