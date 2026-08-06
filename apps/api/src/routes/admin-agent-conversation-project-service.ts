import {
  type AdminAgentConversationProjectDetail,
  type AdminAgentConversationProjectListInput,
  type AdminAgentConversationProjectListResponse,
  type AdminAgentConversationProjectSummary,
  type AdminAgentConversationToolFilter,
  agentRunStatusSchema,
} from "@repo/shared";
import { and, asc, count, countDistinct, desc, eq, ilike, inArray, or, sql } from "drizzle-orm";
import type { SQL } from "drizzle-orm";
import { db } from "../db";
import { agentEvents, agentMessages, agentRuns, agentSteps, projects, user } from "../db/schema";
import { hydrateAdminAgentGenerationTaskMessages } from "./admin-agent-conversation-generation-evidence";
import { sanitizeAgentConversationValue } from "./admin-agent-conversation-sanitizer";
import { selectListRunRows, summarizeRuns, textPreview } from "./admin-agent-conversation-service";

export async function listAdminAgentConversationProjects(
  input: AdminAgentConversationProjectListInput,
): Promise<AdminAgentConversationProjectListResponse> {
  const pattern = input.search?.trim() ? `%${input.search.trim()}%` : null;
  const where = pattern
    ? or(ilike(projects.name, pattern), ilike(user.name, pattern), ilike(user.email, pattern))
    : undefined;
  const offset = (input.page - 1) * input.limit;
  const [rows, [{ value: total }]] = await Promise.all([
    db
      .select({
        projectId: projects.id,
        projectName: projects.name,
        projectDeletedAt: projects.deletedAt,
        userId: user.id,
        userName: user.name,
        userEmail: user.email,
        runCount: count(agentRuns.id),
      })
      .from(agentRuns)
      .innerJoin(projects, eq(agentRuns.projectId, projects.id))
      .innerJoin(user, eq(agentRuns.userId, user.id))
      .where(where)
      .groupBy(projects.id, projects.name, projects.deletedAt, user.id, user.name, user.email)
      .orderBy(desc(sql`max(${agentRuns.createdAt})`), desc(projects.id))
      .limit(input.limit)
      .offset(offset),
    db
      .select({ value: countDistinct(agentRuns.projectId) })
      .from(agentRuns)
      .innerJoin(projects, eq(agentRuns.projectId, projects.id))
      .innerJoin(user, eq(agentRuns.userId, user.id))
      .where(where),
  ]);
  const projectIds = rows.map((row) => row.projectId);
  if (projectIds.length === 0) {
    return { projects: [], pagination: { page: input.page, limit: input.limit, total } };
  }

  const runRows = await db
    .select({
      projectId: agentRuns.projectId,
      status: agentRuns.status,
      createdAt: agentRuns.createdAt,
      userMessageContent: agentMessages.content,
      needsAttention: sql<boolean>`(
        ${agentRuns.status} IN ('failed', 'limit_reached')
        OR EXISTS (
          SELECT 1 FROM ${agentEvents}
          WHERE run_id = ${agentRuns.id}
            AND (
              type = 'error'
              OR (type = 'tool_status' AND payload ->> 'status' = 'error')
            )
        )
        OR EXISTS (
          SELECT 1 FROM ${agentSteps}
          WHERE run_id = ${agentRuns.id}
            AND CASE
              WHEN jsonb_typeof(response_content -> 'anomalies') = 'array'
              THEN jsonb_array_length(response_content -> 'anomalies') > 0
              ELSE false
            END
        )
      )`,
      rank: sql<number>`row_number() over (partition by ${agentRuns.projectId} order by ${agentRuns.createdAt} desc, ${agentRuns.id} desc)`,
    })
    .from(agentRuns)
    .leftJoin(agentMessages, eq(agentRuns.userMessageId, agentMessages.id))
    .where(inArray(agentRuns.projectId, projectIds));
  const attentionCountByProject = new Map<string, number>();
  const latestByProject = new Map<
    string,
    { status: string; createdAt: Date; userMessagePreview: string | null }
  >();
  for (const row of runRows) {
    if (row.needsAttention) {
      attentionCountByProject.set(
        row.projectId,
        (attentionCountByProject.get(row.projectId) ?? 0) + 1,
      );
    }
    if (Number(row.rank) === 1 && !latestByProject.has(row.projectId)) {
      latestByProject.set(row.projectId, {
        status: row.status,
        createdAt: row.createdAt,
        userMessagePreview: textPreview(row.userMessageContent),
      });
    }
  }

  const projectSummaries: AdminAgentConversationProjectSummary[] = rows.map((row) => {
    const latest = latestByProject.get(row.projectId);
    return {
      projectId: row.projectId,
      name: row.projectName,
      deletedAt: row.projectDeletedAt?.toISOString() ?? null,
      user: { id: row.userId, name: row.userName, email: row.userEmail },
      conversationTurnCount: row.runCount,
      latestUserMessagePreview: latest?.userMessagePreview ?? null,
      attentionCount: attentionCountByProject.get(row.projectId) ?? 0,
      lastActivityAt: latest?.createdAt.toISOString() ?? null,
      latestTurnStatus: latest ? agentRunStatusSchema.parse(latest.status) : null,
    };
  });

  return {
    projects: projectSummaries,
    pagination: { page: input.page, limit: input.limit, total },
  };
}

export async function getAdminAgentConversationProjectDetail(
  projectId: string,
  toolFilter?: AdminAgentConversationToolFilter,
): Promise<AdminAgentConversationProjectDetail | null> {
  const [projectRows, runIdRows] = await Promise.all([
    db
      .select({
        id: projects.id,
        name: projects.name,
        deletedAt: projects.deletedAt,
        userId: user.id,
        userName: user.name,
        userEmail: user.email,
      })
      .from(projects)
      .innerJoin(user, eq(projects.userId, user.id))
      .where(eq(projects.id, projectId))
      .limit(1),
    db
      .select({
        id: agentRuns.id,
        userMessageId: agentRuns.userMessageId,
        assistantMessageId: agentRuns.assistantMessageId,
      })
      .from(agentRuns)
      .where(eq(agentRuns.projectId, projectId)),
  ]);
  const project = projectRows[0];
  if (!project) return null;

  const [runRows, messageRows] = await Promise.all([
    selectListRunRows(buildProjectRunFilter(projectId, toolFilter), 100, 0),
    db
      .select()
      .from(agentMessages)
      .where(eq(agentMessages.projectId, projectId))
      .orderBy(asc(agentMessages.createdAt), asc(agentMessages.id))
      .limit(500),
  ]);
  const runByMessage = new Map<string, string>();
  for (const run of runIdRows) {
    if (run.userMessageId) runByMessage.set(run.userMessageId, run.id);
    if (run.assistantMessageId) runByMessage.set(run.assistantMessageId, run.id);
  }

  const messages = await hydrateAdminAgentGenerationTaskMessages({
    projectId,
    userId: project.userId,
    messages: messageRows.map((message) => ({
      id: message.id,
      role: message.role as "user" | "assistant",
      content: message.content,
      createdAt: message.createdAt.toISOString(),
      runId: runByMessage.get(message.id) ?? null,
    })),
  });
  const detail: AdminAgentConversationProjectDetail = {
    project: {
      id: project.id,
      name: project.name,
      deletedAt: project.deletedAt?.toISOString() ?? null,
    },
    user: { id: project.userId, name: project.userName, email: project.userEmail },
    runs: await summarizeRuns(runRows),
    messages,
  };
  return sanitizeAgentConversationValue(detail) as AdminAgentConversationProjectDetail;
}

function buildProjectRunFilter(
  projectId: string,
  toolFilter: AdminAgentConversationToolFilter | undefined,
): SQL {
  const filters: SQL[] = [eq(agentRuns.projectId, projectId)];
  if (toolFilter === "no_tools") {
    filters.push(
      sql`NOT EXISTS (SELECT 1 FROM ${agentEvents} WHERE run_id = ${agentRuns.id} AND type = 'tool_call')`,
    );
  } else if (toolFilter && toolFilter !== "all") {
    filters.push(
      sql`EXISTS (SELECT 1 FROM ${agentEvents} WHERE run_id = ${agentRuns.id} AND type = 'tool_call' AND payload ->> 'toolName' = ${toolFilter})`,
    );
  }
  return and(...filters) ?? eq(agentRuns.projectId, projectId);
}
