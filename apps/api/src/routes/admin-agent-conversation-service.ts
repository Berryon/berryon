import {
  ADMIN_AGENT_CONVERSATION_LIST_PREVIEW_MAX_LENGTH,
  type AdminAgentConversationDetail,
  type AdminAgentConversationEvent,
  type AdminAgentConversationListInput,
  type AdminAgentConversationListResponse,
  type AdminAgentConversationMessage,
  type AdminAgentConversationStep,
  type AdminAgentConversationSummary,
  type AdminAgentConversationTokenUsage,
  agentRunStatusSchema,
} from "@repo/shared";
import {
  and,
  asc,
  count,
  desc,
  eq,
  gte,
  ilike,
  inArray,
  lte,
  or,
  type SQL,
  sql,
} from "drizzle-orm";
import { alias } from "drizzle-orm/pg-core";
import { db } from "../db";
import {
  agentEvents,
  agentMessages,
  agentRuns,
  agentSteps,
  generationTasks,
  projects,
  user,
} from "../db/schema";
import { loadAdminAgentGenerationEvidence } from "./admin-agent-conversation-generation-evidence";
import { sanitizeAgentConversationValue } from "./admin-agent-conversation-sanitizer";
import { isAgentRequestSnapshotRef, loadAgentRequestSnapshot } from "./agent/agent-log-store";

const userMessage = alias(agentMessages, "admin_agent_user_message");
const assistantMessage = alias(agentMessages, "admin_agent_assistant_message");

const listRunSelection = {
  id: agentRuns.id,
  status: agentRuns.status,
  model: agentRuns.model,
  version: agentRuns.releaseVersion,
  requestId: agentRuns.requestId,
  selectedSkillId: agentRuns.selectedSkillId,
  createdAt: agentRuns.createdAt,
  updatedAt: agentRuns.updatedAt,
  userId: user.id,
  userName: user.name,
  userEmail: user.email,
  projectId: projects.id,
  projectName: projects.name,
  projectDeletedAt: projects.deletedAt,
  userMessageContent: userMessage.content,
};

const detailRunSelection = {
  ...listRunSelection,
  userMessageId: userMessage.id,
  userMessageRole: userMessage.role,
  userMessageCreatedAt: userMessage.createdAt,
  assistantMessageId: assistantMessage.id,
  assistantMessageRole: assistantMessage.role,
  assistantMessageContent: assistantMessage.content,
  assistantMessageCreatedAt: assistantMessage.createdAt,
  requestSnapshot: agentRuns.requestSnapshot,
};

export type RunRow = Awaited<ReturnType<typeof selectListRunRows>>[number];
type SummaryStep = {
  runId: string;
  usage: Record<string, unknown> | null;
  anomalyCount: number;
};
type SummaryEvent = {
  runId: string;
  type: string;
  toolName: string | null;
  toolStatus: string | null;
  errorMessage: string | null;
};
type StoredAgentEvent = typeof agentEvents.$inferSelect;
type StoredSummaryEvent = Pick<StoredAgentEvent, "runId" | "type" | "payload">;

const summaryEventTypes: StoredAgentEvent["type"][] = ["tool_call", "tool_status", "error"];

export function selectListRunRows(where: SQL | undefined, limit: number, offset: number) {
  return db
    .select(listRunSelection)
    .from(agentRuns)
    .innerJoin(user, eq(agentRuns.userId, user.id))
    .innerJoin(projects, eq(agentRuns.projectId, projects.id))
    .leftJoin(userMessage, eq(agentRuns.userMessageId, userMessage.id))
    .where(where)
    .orderBy(desc(agentRuns.createdAt), desc(agentRuns.id))
    .limit(limit)
    .offset(offset);
}

function selectDetailRunRows(runId: string) {
  return db
    .select(detailRunSelection)
    .from(agentRuns)
    .innerJoin(user, eq(agentRuns.userId, user.id))
    .innerJoin(projects, eq(agentRuns.projectId, projects.id))
    .leftJoin(userMessage, eq(agentRuns.userMessageId, userMessage.id))
    .leftJoin(assistantMessage, eq(agentRuns.assistantMessageId, assistantMessage.id))
    .where(eq(agentRuns.id, runId))
    .limit(1);
}

function buildFilters(input: AdminAgentConversationListInput): SQL[] {
  const filters: SQL[] = [];
  if (input.search) {
    const pattern = `%${input.search}%`;
    const searchFilter = or(
      sql`${agentRuns.id}::text ILIKE ${pattern}`,
      ilike(agentRuns.requestId, pattern),
      ilike(user.name, pattern),
      ilike(user.email, pattern),
      ilike(projects.name, pattern),
      sql`EXISTS (
        SELECT 1 FROM ${agentEvents}
        WHERE run_id = ${agentRuns.id}
          AND (
            payload ->> 'taskId' ILIKE ${pattern}
            OR payload ->> 'errorCode' ILIKE ${pattern}
            OR payload ->> 'code' ILIKE ${pattern}
          )
      )`,
      sql`EXISTS (
        SELECT 1 FROM ${generationTasks}
        WHERE request_payload #>> '{metadata,agent,runId}' = ${agentRuns.id}::text
          AND (
            ${generationTasks.id}::text ILIKE ${pattern}
            OR ${generationTasks.providerRequestId} ILIKE ${pattern}
          )
      )`,
    );
    if (searchFilter) filters.push(searchFilter);
  }
  if (input.status) filters.push(eq(agentRuns.status, input.status));
  if (input.model) filters.push(ilike(agentRuns.model, `%${input.model}%`));
  if (input.toolFilter && input.toolFilter !== "all") {
    if (input.toolFilter === "no_tools") {
      filters.push(
        sql`NOT EXISTS (SELECT 1 FROM ${agentEvents} WHERE run_id = ${agentRuns.id} AND type = 'tool_call')`,
      );
    } else {
      filters.push(
        sql`EXISTS (SELECT 1 FROM ${agentEvents} WHERE run_id = ${agentRuns.id} AND type = 'tool_call' AND payload ->> 'toolName' = ${input.toolFilter})`,
      );
    }
  }
  if (input.from) filters.push(gte(agentRuns.createdAt, new Date(input.from)));
  if (input.to) filters.push(lte(agentRuns.createdAt, new Date(input.to)));
  return filters;
}

function toRecord(value: unknown): Record<string, unknown> | null {
  if (!value || typeof value !== "object" || Array.isArray(value)) return null;
  return value as Record<string, unknown>;
}

function truncateListPreview(value: string | null): string | null {
  if (value === null || value.length <= ADMIN_AGENT_CONVERSATION_LIST_PREVIEW_MAX_LENGTH) {
    return value;
  }
  return `${value.slice(0, ADMIN_AGENT_CONVERSATION_LIST_PREVIEW_MAX_LENGTH - 1)}…`;
}

export function textPreview(content: unknown): string | null {
  if (!Array.isArray(content)) return null;
  const text = content
    .map((segment) => {
      const record = toRecord(segment);
      return record?.type === "text" && typeof record.content === "string" ? record.content : null;
    })
    .filter((value): value is string => Boolean(value))
    .join("\n")
    .trim();
  return truncateListPreview(text || null);
}

const usageKeys = {
  inputTokens: ["input_tokens", "inputTokens", "input_token_count", "inputTokenCount"],
  outputTokens: ["output_tokens", "outputTokens", "output_token_count", "outputTokenCount"],
  cacheCreationInputTokens: [
    "cache_creation_input_tokens",
    "cacheCreationInputTokens",
    "cacheWriteInputTokens",
    "cache_creation_tokens",
    "cacheCreationTokens",
  ],
  cacheReadInputTokens: [
    "cache_read_input_tokens",
    "cacheReadInputTokens",
    "cache_read_tokens",
    "cacheReadTokens",
  ],
} as const;

function tokenCount(usage: Record<string, unknown>, keys: readonly string[]): number {
  for (const key of keys) {
    const value = usage[key];
    const numberValue = typeof value === "number" ? value : Number(value);
    if (Number.isFinite(numberValue) && numberValue >= 0) return Math.trunc(numberValue);
  }
  return 0;
}

function aggregateUsage(steps: SummaryStep[]): AdminAgentConversationTokenUsage {
  const total: AdminAgentConversationTokenUsage = {
    inputTokens: 0,
    outputTokens: 0,
    cacheCreationInputTokens: 0,
    cacheReadInputTokens: 0,
  };
  for (const step of steps) {
    if (!step.usage) continue;
    for (const [key, aliases] of Object.entries(usageKeys) as [
      keyof AdminAgentConversationTokenUsage,
      readonly string[],
    ][]) {
      total[key] += tokenCount(step.usage, aliases);
    }
  }
  return total;
}

function buildSummary(
  row: RunRow,
  steps: SummaryStep[],
  events: SummaryEvent[],
): AdminAgentConversationSummary {
  const toolNames: string[] = [];
  let errorMessage: string | null = null;
  for (const event of events) {
    if (event.type === "tool_call" && event.toolName) {
      if (!toolNames.includes(event.toolName)) toolNames.push(event.toolName);
    }
    const isErrorEvent = event.type === "error";
    const isFailedTool = event.type === "tool_status" && event.toolStatus === "error";
    if ((isErrorEvent || isFailedTool) && errorMessage === null && event.errorMessage) {
      errorMessage = truncateListPreview(event.errorMessage);
    }
  }

  const summary: AdminAgentConversationSummary = {
    id: row.id,
    status: agentRunStatusSchema.parse(row.status),
    model: row.model,
    version: row.version,
    requestId: row.requestId,
    selectedSkillId: row.selectedSkillId,
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
    durationMs: Math.max(0, row.updatedAt.getTime() - row.createdAt.getTime()),
    user: { id: row.userId, name: row.userName, email: row.userEmail },
    project: {
      id: row.projectId,
      name: row.projectName,
      deletedAt: row.projectDeletedAt?.toISOString() ?? null,
    },
    userMessagePreview: textPreview(row.userMessageContent),
    turnCount: steps.length,
    anomalyCount: steps.reduce((total, step) => total + step.anomalyCount, 0),
    toolNames,
    tokenUsage: aggregateUsage(steps),
    hasError:
      row.status === "failed" ||
      events.some(
        (event) =>
          event.type === "error" || (event.type === "tool_status" && event.toolStatus === "error"),
      ),
    errorMessage,
  };
  const sanitizedSummary = sanitizeAgentConversationValue(summary) as AdminAgentConversationSummary;
  return {
    ...sanitizedSummary,
    userMessagePreview: truncateListPreview(sanitizedSummary.userMessagePreview),
    errorMessage: truncateListPreview(sanitizedSummary.errorMessage),
  };
}

function summaryEventFromStored(event: StoredSummaryEvent): SummaryEvent {
  const payload = toRecord(event.payload);
  let errorMessage: string | null = null;
  if (typeof payload?.errorMessage === "string") {
    errorMessage = payload.errorMessage;
  } else if (typeof payload?.error === "string") {
    errorMessage = payload.error;
  } else if (typeof payload?.message === "string") {
    errorMessage = payload.message;
  }
  return {
    runId: event.runId,
    type: event.type,
    toolName: typeof payload?.toolName === "string" ? payload.toolName : null,
    toolStatus: typeof payload?.status === "string" ? payload.status : null,
    errorMessage,
  };
}

function groupByRun<T extends { runId: string }>(rows: T[]): Map<string, T[]> {
  const grouped = new Map<string, T[]>();
  for (const row of rows) {
    const group = grouped.get(row.runId) ?? [];
    group.push(row);
    grouped.set(row.runId, group);
  }
  return grouped;
}

export async function summarizeRuns(rows: RunRow[]): Promise<AdminAgentConversationSummary[]> {
  const runIds = rows.map((row) => row.id);
  if (runIds.length === 0) return [];

  const [steps, events] = await Promise.all([
    db
      .select({
        runId: agentSteps.runId,
        usage: agentSteps.usage,
        responseContent: agentSteps.responseContent,
      })
      .from(agentSteps)
      .where(inArray(agentSteps.runId, runIds)),
    db
      .select({
        runId: agentEvents.runId,
        type: agentEvents.type,
        toolName: sql<string | null>`${agentEvents.payload} ->> 'toolName'`,
        toolStatus: sql<string | null>`${agentEvents.payload} ->> 'status'`,
        errorMessage: sql<string | null>`coalesce(
          ${agentEvents.payload} ->> 'errorMessage',
          ${agentEvents.payload} ->> 'error',
          ${agentEvents.payload} ->> 'message'
        )`,
      })
      .from(agentEvents)
      .where(and(inArray(agentEvents.runId, runIds), inArray(agentEvents.type, summaryEventTypes)))
      .orderBy(asc(agentEvents.sequence)),
  ]);
  const eventsByRun = groupByRun(events);
  const normalizedSteps = steps.map((step) => ({
    runId: step.runId,
    usage: step.usage,
    anomalyCount: countAnomalies(step.responseContent),
  }));
  const stepsByRun = groupByRun(normalizedSteps);

  return rows.map((row) =>
    buildSummary(row, stepsByRun.get(row.id) ?? [], eventsByRun.get(row.id) ?? []),
  );
}

function countAnomalies(responseContent: unknown): number {
  const record = toRecord(responseContent);
  if (!record || !Array.isArray(record.anomalies)) return 0;
  return record.anomalies.filter((value): value is string => typeof value === "string").length;
}

export async function listAdminAgentConversations(
  input: AdminAgentConversationListInput,
): Promise<AdminAgentConversationListResponse> {
  const where = and(...buildFilters(input));
  const offset = (input.page - 1) * input.limit;
  const [rows, [{ value: total }]] = await Promise.all([
    selectListRunRows(where, input.limit, offset),
    db
      .select({ value: count() })
      .from(agentRuns)
      .innerJoin(user, eq(agentRuns.userId, user.id))
      .innerJoin(projects, eq(agentRuns.projectId, projects.id))
      .where(where),
  ]);

  return {
    runs: await summarizeRuns(rows),
    pagination: { page: input.page, limit: input.limit, total },
  };
}

function mapMessage(
  id: string | null,
  role: string | null,
  content: unknown,
  createdAt: Date | null,
): AdminAgentConversationMessage | null {
  if (!id || !role || !Array.isArray(content) || !createdAt) return null;
  return {
    id,
    role: role as AdminAgentConversationMessage["role"],
    content: content as AdminAgentConversationMessage["content"],
    createdAt: createdAt.toISOString(),
  };
}

async function resolveAgentRequestSnapshot(
  stored: unknown,
): Promise<Record<string, unknown> | null> {
  if (!isAgentRequestSnapshotRef(stored)) {
    return (stored as Record<string, unknown> | null) ?? null;
  }
  try {
    return await loadAgentRequestSnapshot(stored);
  } catch {
    // Snapshot storage is best-effort; Raw Data falls back to the reference.
    return null;
  }
}

export async function getAdminAgentConversationDetail(
  runId: string,
): Promise<AdminAgentConversationDetail | null> {
  const rows = await selectDetailRunRows(runId);
  const row = rows[0];
  if (!row) return null;

  const [eventRows, stepRows] = await Promise.all([
    db
      .select({
        id: agentEvents.id,
        runId: agentEvents.runId,
        type: agentEvents.type,
        payload: agentEvents.payload,
        sequence: agentEvents.sequence,
        createdAt: agentEvents.createdAt,
      })
      .from(agentEvents)
      .where(eq(agentEvents.runId, runId))
      .orderBy(asc(agentEvents.sequence)),
    db
      .select()
      .from(agentSteps)
      .where(eq(agentSteps.runId, runId))
      .orderBy(asc(agentSteps.turnIndex), asc(agentSteps.createdAt), asc(agentSteps.id)),
  ]);
  const events = eventRows.map(
    (event) =>
      ({ ...event, createdAt: event.createdAt.toISOString() }) as AdminAgentConversationEvent,
  );
  const steps = stepRows.map(
    (step) => ({ ...step, createdAt: step.createdAt.toISOString() }) as AdminAgentConversationStep,
  );
  const assistant = mapMessage(
    row.assistantMessageId,
    row.assistantMessageRole,
    row.assistantMessageContent,
    row.assistantMessageCreatedAt,
  );
  const generationEvidence = await loadAdminAgentGenerationEvidence({
    message: assistant,
    events,
    projectId: row.projectId,
    userId: row.userId,
  });
  const detail: AdminAgentConversationDetail = {
    run: buildSummary(
      row,
      stepRows.map((step) => ({
        runId: step.runId,
        usage: step.usage,
        anomalyCount: countAnomalies(step.responseContent),
      })),
      eventRows.map(summaryEventFromStored),
    ),
    userMessage: mapMessage(
      row.userMessageId,
      row.userMessageRole,
      row.userMessageContent,
      row.userMessageCreatedAt,
    ),
    assistantMessage: generationEvidence.assistantMessage,
    requestSnapshot: await resolveAgentRequestSnapshot(row.requestSnapshot),
    generationTasks: generationEvidence.generationTasks,
    events,
    steps,
  };
  return sanitizeAgentConversationValue(detail) as AdminAgentConversationDetail;
}
