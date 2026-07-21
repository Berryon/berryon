import {
  type AdminAgentConversationDetail,
  type AdminAgentConversationEvent,
  type AdminAgentConversationListInput,
  type AdminAgentConversationListResponse,
  type AdminAgentConversationMessage,
  type AdminAgentConversationStep,
  type AdminAgentConversationSummary,
  type AdminAgentConversationTokenUsage,
  adminAgentConversationStatusSchema,
} from "@repo/shared";
import {
  type SQL,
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
  sql,
} from "drizzle-orm";
import { alias } from "drizzle-orm/pg-core";
import { db } from "../db";
import { agentEvents, agentMessages, agentRuns, agentSteps, projects, user } from "../db/schema";

const userMessage = alias(agentMessages, "admin_agent_user_message");
const assistantMessage = alias(agentMessages, "admin_agent_assistant_message");

const runSelection = {
  id: agentRuns.id,
  status: agentRuns.status,
  model: agentRuns.model,
  selectedSkillId: agentRuns.selectedSkillId,
  createdAt: agentRuns.createdAt,
  updatedAt: agentRuns.updatedAt,
  userId: user.id,
  userName: user.name,
  userEmail: user.email,
  projectId: projects.id,
  projectName: projects.name,
  projectDeletedAt: projects.deletedAt,
  userMessageId: userMessage.id,
  userMessageRole: userMessage.role,
  userMessageContent: userMessage.content,
  userMessageCreatedAt: userMessage.createdAt,
  assistantMessageId: assistantMessage.id,
  assistantMessageRole: assistantMessage.role,
  assistantMessageContent: assistantMessage.content,
  assistantMessageCreatedAt: assistantMessage.createdAt,
};

type RunRow = Awaited<ReturnType<typeof selectRunRows>>[number];
type SummaryStep = { runId: string; usage: Record<string, unknown> | null };
type SummaryEvent = {
  id: string;
  runId: string;
  type: string;
  createdAt: Date;
  toolName: string | null;
  errorMessage: string | null;
  textRole: string | null;
  text: string | null;
};
type StoredAgentEvent = typeof agentEvents.$inferSelect;
type StoredSummaryEvent = Pick<StoredAgentEvent, "id" | "runId" | "type" | "payload" | "createdAt">;

const summaryEventTypes: StoredAgentEvent["type"][] = ["tool_call", "error", "text_segment"];

function selectRunRows(where: SQL | undefined, limit: number, offset: number) {
  return db
    .select(runSelection)
    .from(agentRuns)
    .innerJoin(user, eq(agentRuns.userId, user.id))
    .innerJoin(projects, eq(agentRuns.projectId, projects.id))
    .leftJoin(userMessage, eq(agentRuns.userMessageId, userMessage.id))
    .leftJoin(assistantMessage, eq(agentRuns.assistantMessageId, assistantMessage.id))
    .where(where)
    .orderBy(desc(agentRuns.createdAt), desc(agentRuns.id))
    .limit(limit)
    .offset(offset);
}

function buildFilters(input: AdminAgentConversationListInput): SQL[] {
  const filters: SQL[] = [];
  if (input.search) {
    const pattern = `%${input.search}%`;
    const searchFilter = or(
      sql`${agentRuns.id}::text ILIKE ${pattern}`,
      ilike(user.name, pattern),
      ilike(user.email, pattern),
      ilike(projects.name, pattern),
    );
    if (searchFilter) filters.push(searchFilter);
  }
  if (input.status) filters.push(eq(agentRuns.status, input.status));
  if (input.model) filters.push(ilike(agentRuns.model, `%${input.model}%`));
  if (input.from) filters.push(gte(agentRuns.createdAt, new Date(input.from)));
  if (input.to) filters.push(lte(agentRuns.createdAt, new Date(input.to)));
  return filters;
}

function toRecord(value: unknown): Record<string, unknown> | null {
  if (!value || typeof value !== "object" || Array.isArray(value)) return null;
  return value as Record<string, unknown>;
}

function textPreview(content: unknown): string | null {
  if (!Array.isArray(content)) return null;
  const text = content
    .map((segment) => {
      const record = toRecord(segment);
      return record?.type === "text" && typeof record.content === "string" ? record.content : null;
    })
    .filter((value): value is string => Boolean(value))
    .join("\n")
    .trim();
  return text || null;
}

function eventTextPreview(events: SummaryEvent[], role: "user" | "assistant"): string | null {
  const text = events
    .filter(
      (event): event is SummaryEvent & { text: string } =>
        event.type === "text_segment" && event.textRole === role && typeof event.text === "string",
    )
    .map((event) => event.text)
    .join("\n")
    .trim();
  return text || null;
}

const usageKeys = {
  inputTokens: ["input_tokens", "inputTokens", "input_token_count", "inputTokenCount"],
  outputTokens: ["output_tokens", "outputTokens", "output_token_count", "outputTokenCount"],
  cacheCreationInputTokens: [
    "cache_creation_input_tokens",
    "cacheCreationInputTokens",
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
    if (event.type === "error" && errorMessage === null && event.errorMessage) {
      errorMessage = event.errorMessage;
    }
  }

  const summary: AdminAgentConversationSummary = {
    id: row.id,
    status: adminAgentConversationStatusSchema.parse(row.status),
    model: row.model,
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
    assistantMessagePreview:
      textPreview(row.assistantMessageContent) ?? eventTextPreview(events, "assistant"),
    turnCount: steps.length,
    toolNames,
    tokenUsage: aggregateUsage(steps),
    hasError: row.status === "failed" || events.some((event) => event.type === "error"),
    errorMessage,
  };
  return sanitizeAgentConversationValue(summary) as AdminAgentConversationSummary;
}

function summaryEventFromStored(event: StoredSummaryEvent): SummaryEvent {
  const payload = toRecord(event.payload);
  return {
    id: event.id,
    runId: event.runId,
    type: event.type,
    createdAt: event.createdAt,
    toolName: typeof payload?.toolName === "string" ? payload.toolName : null,
    errorMessage: typeof payload?.message === "string" ? payload.message : null,
    textRole: typeof payload?.role === "string" ? payload.role : null,
    text: typeof payload?.text === "string" ? payload.text : null,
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

export async function listAdminAgentConversations(
  input: AdminAgentConversationListInput,
): Promise<AdminAgentConversationListResponse> {
  const where = and(...buildFilters(input));
  const offset = (input.page - 1) * input.limit;
  const [rows, [{ value: total }]] = await Promise.all([
    selectRunRows(where, input.limit, offset),
    db
      .select({ value: count() })
      .from(agentRuns)
      .innerJoin(user, eq(agentRuns.userId, user.id))
      .innerJoin(projects, eq(agentRuns.projectId, projects.id))
      .where(where),
  ]);
  const runIds = rows.map((row) => row.id);
  if (runIds.length === 0) {
    return { runs: [], pagination: { page: input.page, limit: input.limit, total } };
  }

  const [steps, events] = await Promise.all([
    db
      .select({ runId: agentSteps.runId, usage: agentSteps.usage })
      .from(agentSteps)
      .where(inArray(agentSteps.runId, runIds)),
    db
      .select({
        id: agentEvents.id,
        runId: agentEvents.runId,
        type: agentEvents.type,
        createdAt: agentEvents.createdAt,
        toolName: sql<string | null>`${agentEvents.payload} ->> 'toolName'`,
        errorMessage: sql<string | null>`${agentEvents.payload} ->> 'message'`,
        textRole: sql<string | null>`${agentEvents.payload} ->> 'role'`,
        text: sql<string | null>`${agentEvents.payload} ->> 'text'`,
      })
      .from(agentEvents)
      .where(and(inArray(agentEvents.runId, runIds), inArray(agentEvents.type, summaryEventTypes)))
      .orderBy(asc(agentEvents.createdAt), asc(agentEvents.id)),
  ]);
  const stepsByRun = groupByRun(steps);
  const eventsByRun = groupByRun(events);

  return {
    runs: rows.map((row) =>
      buildSummary(row, stepsByRun.get(row.id) ?? [], eventsByRun.get(row.id) ?? []),
    ),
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

const sensitiveKeys = new Set([
  "authorization",
  "proxyauthorization",
  "xapikey",
  "cookie",
  "setcookie",
  "apikey",
  "apisecret",
  "authtoken",
  "token",
  "accesstoken",
  "refreshtoken",
  "sessiontoken",
  "idtoken",
  "password",
  "secret",
  "clientsecret",
  "credential",
  "privatekey",
  "secretkey",
]);
const sensitiveQueryKeys = new Set([
  ...sensitiveKeys,
  "signature",
  "sig",
  "securitytoken",
  "xamzsignature",
  "xamzcredential",
  "xamzsecuritytoken",
  "xgoogsignature",
  "xgoogcredential",
  "xgoogsecuritytoken",
]);

function normalizeKey(key: string): string {
  return key.toLowerCase().replace(/[^a-z0-9]/g, "");
}

function sanitizeString(value: string): string {
  if (/^data:/i.test(value.trim())) return "[REDACTED_DATA_URL]";
  const sanitizedValue = value.replace(/\bdata:[^\s"'<>]+/gi, "[REDACTED_DATA_URL]");
  if (!/^https?:\/\//i.test(sanitizedValue)) return sanitizedValue;
  try {
    const url = new URL(sanitizedValue);
    let redacted = sanitizedValue !== value;
    for (const key of [...url.searchParams.keys()]) {
      if (sensitiveQueryKeys.has(normalizeKey(key))) {
        url.searchParams.set(key, "[REDACTED]");
        redacted = true;
      }
    }
    return redacted ? url.toString() : value;
  } catch {
    return sanitizedValue;
  }
}

export function sanitizeAgentConversationValue(value: unknown): unknown {
  if (typeof value === "string") return sanitizeString(value);
  if (Array.isArray(value)) return value.map(sanitizeAgentConversationValue);
  const record = toRecord(value);
  if (!record) return value;
  return Object.fromEntries(
    Object.entries(record).map(([key, nestedValue]) => [
      key,
      sensitiveKeys.has(normalizeKey(key))
        ? "[REDACTED]"
        : sanitizeAgentConversationValue(nestedValue),
    ]),
  );
}

export async function getAdminAgentConversationDetail(
  runId: string,
): Promise<AdminAgentConversationDetail | null> {
  const rows = await selectRunRows(eq(agentRuns.id, runId), 1, 0);
  const row = rows[0];
  if (!row) return null;

  const [eventRows, stepRows] = await Promise.all([
    db
      .select({
        id: agentEvents.id,
        runId: agentEvents.runId,
        type: agentEvents.type,
        payload: agentEvents.payload,
        createdAt: agentEvents.createdAt,
      })
      .from(agentEvents)
      .where(eq(agentEvents.runId, runId))
      .orderBy(asc(agentEvents.createdAt), asc(agentEvents.id)),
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
  const detail: AdminAgentConversationDetail = {
    run: buildSummary(row, stepRows, eventRows.map(summaryEventFromStored)),
    userMessage: mapMessage(
      row.userMessageId,
      row.userMessageRole,
      row.userMessageContent,
      row.userMessageCreatedAt,
    ),
    assistantMessage: mapMessage(
      row.assistantMessageId,
      row.assistantMessageRole,
      row.assistantMessageContent,
      row.assistantMessageCreatedAt,
    ),
    events,
    steps,
  };
  return sanitizeAgentConversationValue(detail) as AdminAgentConversationDetail;
}
