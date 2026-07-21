import type { AgentEvent } from "@repo/shared";
import { getTableColumns, getTableName } from "drizzle-orm";
import { describe, expect, expectTypeOf, it } from "vitest";
import { agentEvents, agentRuns, agentSteps } from "./schema";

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

  it("keeps run, event, and step row shapes aligned with Agent Runtime v2", () => {
    type AgentRunInsert = typeof agentRuns.$inferInsert;
    type AgentRunSelect = typeof agentRuns.$inferSelect;
    type AgentEventInsert = typeof agentEvents.$inferInsert;
    type AgentEventSelect = typeof agentEvents.$inferSelect;
    type AgentStepInsert = typeof agentSteps.$inferInsert;
    type AgentStepSelect = typeof agentSteps.$inferSelect;

    expectTypeOf<AgentRunInsert>().toMatchTypeOf<{
      projectId: string;
      userId: string;
      status?: string;
      userMessageId?: string | null;
      assistantMessageId?: string | null;
      selectedSkillId?: string | null;
      model?: string | null;
    }>();
    expectTypeOf<AgentRunSelect>().toMatchTypeOf<{
      id: string;
      projectId: string;
      userId: string;
      status: string;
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
