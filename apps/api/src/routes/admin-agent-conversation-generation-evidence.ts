import type {
  AdminAgentConversationEvent,
  AdminAgentConversationMessage,
  AgentMessageSegment,
} from "@repo/shared";
import { and, eq, inArray } from "drizzle-orm";
import { z } from "zod";
import { db } from "../db";
import { generationTasks } from "../db/schema";

type GenerationTaskSegment = Extract<AgentMessageSegment, { type: "generation_task" }>;

const generationTaskIdSchema = z.string().uuid();

function eventTaskId(event: AdminAgentConversationEvent): string | null {
  if (event.type !== "tool_call" && event.type !== "tool_status" && event.type !== "media_result") {
    return null;
  }
  const taskId = event.payload.taskId;
  return taskId && generationTaskIdSchema.safeParse(taskId).success ? taskId : null;
}

function promptFromRequestPayload(value: unknown): string | undefined {
  if (!value || typeof value !== "object" || Array.isArray(value)) return undefined;
  const request = value as Record<string, unknown>;
  const payload =
    request.payload && typeof request.payload === "object" && !Array.isArray(request.payload)
      ? (request.payload as Record<string, unknown>)
      : request;
  return typeof payload.prompt === "string" ? payload.prompt : undefined;
}

function collectTaskReferences(
  message: AdminAgentConversationMessage | null,
  events: AdminAgentConversationEvent[],
): Map<string, GenerationTaskSegment | null> {
  const references = new Map<string, GenerationTaskSegment | null>();
  for (const segment of message?.content ?? []) {
    if (
      segment.type === "generation_task" &&
      generationTaskIdSchema.safeParse(segment.taskId).success
    ) {
      references.set(segment.taskId, segment);
    }
  }
  for (const event of events) {
    const taskId = eventTaskId(event);
    if (taskId && !references.has(taskId)) references.set(taskId, null);
  }
  return references;
}

export async function loadAdminAgentGenerationEvidence(input: {
  message: AdminAgentConversationMessage | null;
  events: AdminAgentConversationEvent[];
  projectId: string;
  userId: string;
}): Promise<{
  assistantMessage: AdminAgentConversationMessage | null;
  generationTasks: GenerationTaskSegment[];
}> {
  const references = collectTaskReferences(input.message, input.events);
  const taskIds = [...references.keys()];
  if (taskIds.length === 0) {
    return { assistantMessage: input.message, generationTasks: [] };
  }

  const rows = await db
    .select({
      id: generationTasks.id,
      type: generationTasks.type,
      status: generationTasks.status,
      requestPayload: generationTasks.requestPayload,
      results: generationTasks.results,
      errorMessage: generationTasks.errorMessage,
    })
    .from(generationTasks)
    .where(
      and(
        inArray(generationTasks.id, taskIds),
        eq(generationTasks.projectId, input.projectId),
        eq(generationTasks.userId, input.userId),
        eq(generationTasks.source, "agent"),
      ),
    );
  const rowsById = new Map(rows.map((row) => [row.id, row]));
  const evidence = taskIds.flatMap((taskId): GenerationTaskSegment[] => {
    const row = rowsById.get(taskId);
    if (!row) return [];
    const stored = references.get(taskId);
    return [
      {
        type: "generation_task",
        taskId,
        mediaType: row.type === "image_generate" ? "image" : "video",
        status: row.status,
        prompt: stored?.prompt ?? promptFromRequestPayload(row.requestPayload),
        aspectRatio: stored?.aspectRatio,
        name: stored?.name,
        results: row.results ?? undefined,
        error: row.errorMessage ?? undefined,
      },
    ];
  });
  const evidenceById = new Map(evidence.map((segment) => [segment.taskId, segment]));
  const assistantMessage = input.message
    ? {
        ...input.message,
        content: input.message.content.map((segment) =>
          segment.type === "generation_task"
            ? (evidenceById.get(segment.taskId) ?? segment)
            : segment,
        ),
      }
    : null;

  return { assistantMessage, generationTasks: evidence };
}

export async function hydrateAdminAgentGenerationTaskMessages<
  TMessage extends AdminAgentConversationMessage,
>(input: {
  messages: TMessage[];
  projectId: string;
  userId: string;
}): Promise<TMessage[]> {
  const taskIds = [
    ...new Set(
      input.messages.flatMap((message) =>
        message.content.flatMap((segment) =>
          segment.type === "generation_task" &&
          generationTaskIdSchema.safeParse(segment.taskId).success
            ? [segment.taskId]
            : [],
        ),
      ),
    ),
  ];
  if (taskIds.length === 0) return input.messages;

  const rows = await db
    .select({
      id: generationTasks.id,
      type: generationTasks.type,
      status: generationTasks.status,
      requestPayload: generationTasks.requestPayload,
      results: generationTasks.results,
      errorMessage: generationTasks.errorMessage,
    })
    .from(generationTasks)
    .where(
      and(
        inArray(generationTasks.id, taskIds),
        eq(generationTasks.projectId, input.projectId),
        eq(generationTasks.userId, input.userId),
        eq(generationTasks.source, "agent"),
      ),
    );
  const rowsById = new Map(rows.map((row) => [row.id, row]));

  return input.messages.map((message) => ({
    ...message,
    content: message.content.map((segment) => {
      if (segment.type !== "generation_task") return segment;
      const row = rowsById.get(segment.taskId);
      if (!row) return segment;
      return {
        ...segment,
        mediaType: row.type === "image_generate" ? ("image" as const) : ("video" as const),
        status: row.status,
        prompt: segment.prompt ?? promptFromRequestPayload(row.requestPayload),
        results: row.results ?? undefined,
        error: row.errorMessage ?? undefined,
      };
    }),
  }));
}
