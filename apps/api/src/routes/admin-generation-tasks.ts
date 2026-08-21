import { zValidator } from "@hono/zod-validator";
import {
  type AdminGenerationTaskDetail,
  type AdminGenerationTaskListInput,
  type AdminGenerationTaskListResponse,
  type GenerationTaskResult,
  adminGenerationTaskDetailInputSchema,
  adminGenerationTaskListInputSchema,
  splitAdminGenerationTaskSearch,
} from "@repo/shared";
import { type SQL, and, asc, count, desc, eq, exists, ilike, inArray, or, sql } from "drizzle-orm";
import { Hono } from "hono";
import { z } from "zod";
import { db } from "../db";
import {
  session as authSession,
  blockedIps,
  generationAttempts,
  generationTasks,
  user,
} from "../db/schema";
import { appLogger } from "../lib/logger";
import { getSessionOrMock } from "../lib/mock-session";
import { errors, ok } from "../lib/response";
import { requireAdmin } from "../middleware/admin";
import { sanitizeAgentConversationValue as sanitizeAdminValue } from "./admin-agent-conversation-sanitizer";

const uuidSchema = z.string().uuid();

const taskSelection = {
  id: generationTasks.id,
  type: generationTasks.type,
  source: generationTasks.source,
  status: generationTasks.status,
  requestPayload: generationTasks.requestPayload,
  provider: generationTasks.provider,
  providerModel: generationTasks.providerModel,
  providerTaskId: generationTasks.providerTaskId,
  providerRequestId: generationTasks.providerRequestId,
  creditsReserved: generationTasks.creditsReserved,
  creditsFromDaily: generationTasks.creditsFromDaily,
  creditsFromSubscription: generationTasks.creditsFromSubscription,
  creditsFromPermanent: generationTasks.creditsFromPermanent,
  creditsReservationStatus: generationTasks.creditsReservationStatus,
  results: generationTasks.results,
  errorCode: generationTasks.errorCode,
  errorMessage: generationTasks.errorMessage,
  deletedAt: generationTasks.deletedAt,
  createdAt: generationTasks.createdAt,
  startedAt: generationTasks.startedAt,
  finishedAt: generationTasks.finishedAt,
  executionEngine: generationTasks.executionEngine,
  executionPhase: generationTasks.executionPhase,
  user: {
    id: user.id,
    name: user.name,
    email: user.email,
    planTier: user.planTier,
    subscriptionStatus: user.subscriptionStatus,
    banned: user.banned,
    createdAt: user.createdAt,
    latestLoginIp: sql<string | null>`(
      SELECT ${authSession.ipAddress}
      FROM ${authSession}
      WHERE ${authSession.userId} = ${user.id}
        AND ${authSession.ipAddress} IS NOT NULL
      ORDER BY ${authSession.createdAt} DESC
      LIMIT 1
    )`,
    latestLoginIpBlocked: sql<boolean>`EXISTS (
      SELECT 1
      FROM ${blockedIps}
      WHERE ${blockedIps.ipAddress} = (
        SELECT ${authSession.ipAddress}
        FROM ${authSession}
        WHERE ${authSession.userId} = ${user.id}
          AND ${authSession.ipAddress} IS NOT NULL
        ORDER BY ${authSession.createdAt} DESC
        LIMIT 1
      )
    )`,
  },
};

type TaskRow = Awaited<ReturnType<typeof selectTaskRows>>[number];

function toRecord(value: unknown): Record<string, unknown> | null {
  if (!value || typeof value !== "object" || Array.isArray(value)) return null;
  return value as Record<string, unknown>;
}

function taskOperation(row: Pick<TaskRow, "requestPayload" | "type">): string {
  const operation = toRecord(row.requestPayload)?.operation;
  return typeof operation === "string" && operation ? operation : row.type;
}

function inputPreview(payload: unknown): string | null {
  const root = toRecord(payload);
  const nested = toRecord(root?.payload);
  const prompt = nested?.prompt ?? root?.prompt;
  if (typeof prompt !== "string" || !prompt.trim()) return null;
  return String(sanitizeAdminValue(prompt.trim())).slice(0, 300);
}

function sanitizeNullableString(value: string | null): string | null {
  return value === null ? null : String(sanitizeAdminValue(value));
}

function sanitizeResults(results: GenerationTaskResult[] | null): GenerationTaskResult[] {
  return sanitizeAdminValue(results ?? []) as GenerationTaskResult[];
}

function attemptSearchCondition(condition: SQL): SQL {
  return exists(
    db
      .select({ id: generationAttempts.id })
      .from(generationAttempts)
      .where(and(eq(generationAttempts.taskId, generationTasks.id), condition)),
  );
}

function loginIpSearchCondition(condition: SQL): SQL {
  return exists(
    db
      .select({ id: authSession.id })
      .from(authSession)
      .where(and(eq(authSession.userId, user.id), condition)),
  );
}

function searchCondition(search: string): SQL {
  const terms = splitAdminGenerationTaskSearch(search);
  const isBatch = /[,\r\n]/.test(search);

  if (isBatch) {
    const taskIds = terms.filter((term) => uuidSchema.safeParse(term).success);
    const exactMatches: SQL[] = [
      inArray(generationTasks.providerRequestId, terms),
      inArray(generationTasks.providerTaskId, terms),
      inArray(user.id, terms),
      inArray(user.email, terms),
      loginIpSearchCondition(inArray(authSession.ipAddress, terms)),
      attemptSearchCondition(inArray(generationAttempts.providerRequestId, terms)),
    ];
    if (taskIds.length > 0) exactMatches.push(inArray(generationTasks.id, taskIds));
    return or(...exactMatches) as SQL;
  }

  const term = terms[0] ?? search.trim();
  const pattern = `%${term}%`;
  const matches: SQL[] = [
    ilike(user.id, pattern),
    ilike(user.name, pattern),
    ilike(user.email, pattern),
    loginIpSearchCondition(ilike(authSession.ipAddress, pattern)),
    ilike(generationTasks.provider, pattern),
    ilike(generationTasks.providerModel, pattern),
    ilike(generationTasks.providerRequestId, pattern),
    ilike(generationTasks.providerTaskId, pattern),
    attemptSearchCondition(ilike(generationAttempts.providerRequestId, pattern)),
  ];
  if (uuidSchema.safeParse(term).success) {
    matches.push(eq(generationTasks.id, term), eq(generationTasks.projectId, term));
  }
  return or(...matches) as SQL;
}

function listConditions(input: AdminGenerationTaskListInput): SQL[] {
  const conditions: SQL[] = [];
  if (input.status) conditions.push(eq(generationTasks.status, input.status));
  if (input.source) conditions.push(eq(generationTasks.source, input.source));
  if (input.search) conditions.push(searchCondition(input.search));
  return conditions;
}

function selectTaskRows(conditions: SQL[], page: number, limit: number) {
  return db
    .select(taskSelection)
    .from(generationTasks)
    .innerJoin(user, eq(generationTasks.userId, user.id))
    .where(conditions.length ? and(...conditions) : undefined)
    .orderBy(desc(generationTasks.createdAt), desc(generationTasks.id))
    .limit(limit)
    .offset((page - 1) * limit);
}

async function providerRequestIdsByTask(taskIds: string[]): Promise<Map<string, string[]>> {
  if (taskIds.length === 0) return new Map();
  const attempts = await db
    .select({
      taskId: generationAttempts.taskId,
      providerRequestId: generationAttempts.providerRequestId,
    })
    .from(generationAttempts)
    .where(inArray(generationAttempts.taskId, taskIds))
    .orderBy(asc(generationAttempts.number));

  const byTask = new Map<string, string[]>();
  for (const attempt of attempts) {
    if (!attempt.providerRequestId) continue;
    const ids = byTask.get(attempt.taskId) ?? [];
    if (!ids.includes(attempt.providerRequestId)) ids.push(attempt.providerRequestId);
    byTask.set(attempt.taskId, ids);
  }
  return byTask;
}

function toSummary(row: TaskRow, attemptProviderRequestIds: string[]) {
  const providerRequestIds = [...attemptProviderRequestIds];
  if (row.providerRequestId && !providerRequestIds.includes(row.providerRequestId)) {
    providerRequestIds.push(row.providerRequestId);
  }
  return {
    id: row.id,
    operation: taskOperation(row),
    source: row.source as "ui" | "agent" | "marketing_tool",
    status: row.status,
    provider: row.provider,
    providerModel: row.providerModel,
    providerTaskId: row.providerTaskId,
    providerRequestIds,
    creditsReserved: row.creditsReserved,
    creditsReservationStatus: row.creditsReservationStatus,
    inputPreview: inputPreview(row.requestPayload),
    results: sanitizeResults(row.results),
    errorMessage: sanitizeNullableString(row.errorMessage),
    deletedAt: row.deletedAt?.toISOString() ?? null,
    createdAt: row.createdAt.toISOString(),
    startedAt: row.startedAt?.toISOString() ?? null,
    finishedAt: row.finishedAt?.toISOString() ?? null,
    user: {
      ...row.user,
      banned: Boolean(row.user.banned),
      createdAt: row.user.createdAt.toISOString(),
    },
  };
}

export async function listAdminGenerationTasks(
  input: AdminGenerationTaskListInput,
): Promise<AdminGenerationTaskListResponse> {
  const conditions = listConditions(input);
  const [rows, [{ value: total }]] = await Promise.all([
    selectTaskRows(conditions, input.page, input.limit),
    db
      .select({ value: count() })
      .from(generationTasks)
      .innerJoin(user, eq(generationTasks.userId, user.id))
      .where(conditions.length ? and(...conditions) : undefined),
  ]);
  const providerIds = await providerRequestIdsByTask(rows.map((row) => row.id));
  return {
    tasks: rows.map((row) => toSummary(row, providerIds.get(row.id) ?? [])),
    pagination: { page: input.page, limit: input.limit, total },
  };
}

export async function getAdminGenerationTaskDetail(
  taskId: string,
): Promise<AdminGenerationTaskDetail | null> {
  const [row] = await db
    .select(taskSelection)
    .from(generationTasks)
    .innerJoin(user, eq(generationTasks.userId, user.id))
    .where(eq(generationTasks.id, taskId))
    .limit(1);
  if (!row) return null;

  const attempts = await db
    .select({
      id: generationAttempts.id,
      number: generationAttempts.number,
      status: generationAttempts.status,
      providerRequestId: generationAttempts.providerRequestId,
      errorMessage: generationAttempts.errorMessage,
      createdAt: generationAttempts.createdAt,
    })
    .from(generationAttempts)
    .where(eq(generationAttempts.taskId, taskId))
    .orderBy(asc(generationAttempts.number));

  const summary = toSummary(
    row,
    attempts.flatMap((attempt) => (attempt.providerRequestId ? [attempt.providerRequestId] : [])),
  );
  return {
    task: {
      ...summary,
      requestPayload: sanitizeAdminValue(row.requestPayload),
      creditsFromDaily: row.creditsFromDaily,
      creditsFromSubscription: row.creditsFromSubscription,
      creditsFromPermanent: row.creditsFromPermanent,
      errorCode: sanitizeNullableString(row.errorCode),
      executionEngine: row.executionEngine,
      executionPhase: row.executionPhase,
    },
    attempts: attempts.map((attempt) => ({
      ...attempt,
      errorMessage: sanitizeNullableString(attempt.errorMessage),
      createdAt: attempt.createdAt.toISOString(),
    })),
  };
}

const adminGenerationTasksRoute = new Hono()
  .post("/list", requireAdmin, zValidator("json", adminGenerationTaskListInputSchema), async (c) =>
    ok(c, await listAdminGenerationTasks(c.req.valid("json"))),
  )
  .post(
    "/detail",
    requireAdmin,
    zValidator("json", adminGenerationTaskDetailInputSchema),
    async (c) => {
      const session = await getSessionOrMock(c);
      if (!session) return errors.unauthorized(c);
      const { taskId } = c.req.valid("json");
      const detail = await getAdminGenerationTaskDetail(taskId);
      if (!detail) return errors.notFound(c, "Generation task not found");
      appLogger.info(
        { actorUserId: session.user.id, taskId, targetUserId: detail.task.user.id },
        "admin generation task detail read",
      );
      return ok(c, detail);
    },
  );

export default adminGenerationTasksRoute;
