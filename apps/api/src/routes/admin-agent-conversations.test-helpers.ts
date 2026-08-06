import { randomUUID } from "node:crypto";
import type { AgentMessageSegment, AgentRunStatus } from "@repo/shared";
import { eq } from "drizzle-orm";
import { getDb } from "../db";
import { agentEvents, agentMessages, agentRuns, agentSteps, projects } from "../db/schema";
import { createTestProject, createTestUser } from "../test/setup";

export async function seedConversationOwner(input: {
  id?: string;
  name: string;
  email: string;
  projectName: string;
}) {
  const owner = await createTestUser({ id: input.id, name: input.name, email: input.email });
  const project = await createTestProject(owner.id, { name: input.projectName });
  return { owner, project };
}

export async function seedAgentMessage(input: {
  id?: string;
  projectId: string;
  userId: string;
  role: "user" | "assistant";
  content: unknown;
  createdAt?: Date;
}) {
  const [message] = await getDb()
    .insert(agentMessages)
    .values({
      id: input.id ?? randomUUID(),
      projectId: input.projectId,
      userId: input.userId,
      role: input.role,
      content: input.content as AgentMessageSegment[],
      createdAt: input.createdAt,
    })
    .returning();

  if (!message) throw new Error("Failed to seed Agent message");
  return message;
}

export async function seedAgentRun(input: {
  id?: string;
  projectId: string;
  userId: string;
  status?: AgentRunStatus;
  userMessageId?: string | null;
  assistantMessageId?: string | null;
  selectedSkillId?: string | null;
  model?: string | null;
  requestSnapshot?: Record<string, unknown> | { r2Key: string; size: number } | null;
  createdAt?: Date;
  updatedAt?: Date;
}) {
  const [run] = await getDb()
    .insert(agentRuns)
    .values({
      id: input.id ?? randomUUID(),
      projectId: input.projectId,
      userId: input.userId,
      status: input.status ?? "completed",
      userMessageId: input.userMessageId,
      assistantMessageId: input.assistantMessageId,
      selectedSkillId: input.selectedSkillId,
      model: input.model,
      ...(input.requestSnapshot ? { requestSnapshot: input.requestSnapshot } : {}),
      createdAt: input.createdAt,
      updatedAt: input.updatedAt,
    })
    .returning();

  if (!run) throw new Error("Failed to seed Agent Run");
  return run;
}

export async function seedAgentEvent(input: {
  id?: string;
  runId: string;
  projectId: string;
  userId: string;
  type: typeof agentEvents.$inferInsert.type;
  payload: unknown;
  createdAt?: Date;
}) {
  const [event] = await getDb()
    .insert(agentEvents)
    .values({
      ...input,
      id: input.id ?? randomUUID(),
      payload: input.payload,
    } as typeof agentEvents.$inferInsert)
    .returning();

  if (!event) throw new Error("Failed to seed Agent event");
  return event;
}

export async function seedAgentStep(input: {
  id?: string;
  runId: string;
  turnIndex: number;
  provider?: string;
  model?: string | null;
  requestHash?: string | null;
  responseContent?: unknown;
  stopReason?: string | null;
  usage?: Record<string, unknown> | null;
  createdAt?: Date;
}) {
  const [step] = await getDb()
    .insert(agentSteps)
    .values({
      id: input.id ?? randomUUID(),
      runId: input.runId,
      turnIndex: input.turnIndex,
      provider: input.provider ?? "anthropic",
      model: input.model,
      requestHash: input.requestHash,
      responseContent: input.responseContent,
      stopReason: input.stopReason,
      usage: input.usage,
      createdAt: input.createdAt,
    })
    .returning();

  if (!step) throw new Error("Failed to seed Agent step");
  return step;
}

export async function softDeleteProject(projectId: string, deletedAt: Date) {
  await getDb().update(projects).set({ deletedAt }).where(eq(projects.id, projectId));
}
