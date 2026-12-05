import { type AgentRunState, agentSubscriptionRequiredSchema } from "@repo/shared";
import { and, asc, desc, eq, sql } from "drizzle-orm";
import { db } from "../../db";
import { agentMessages, agentRuns } from "../../db/schema";

const AGENT_PROMPT_HISTORY_LIMIT = 20;
export const AGENT_MESSAGE_PAGE_LIMIT = 20;
export const AGENT_MESSAGE_PAGE_LIMIT_MAX = 50;

export interface AgentMessagePageCursor {
  createdAt: string;
  id: string;
}

export type AgentMessageDirection = "older" | "newer";

export interface AgentMessagePageInput {
  direction: AgentMessageDirection;
  cursor?: AgentMessagePageCursor | null;
  limit?: number;
}

export interface AgentMessagePage {
  messages: Array<{
    id: string;
    role: string;
    content: typeof agentMessages.$inferSelect.content;
    createdAt: Date;
    run?: AgentRunState;
  }>;
  nextCursor: AgentMessagePageCursor | null;
  hasMore: boolean;
}

export function createRecentAgentMessageHistoryQuery(projectId: string) {
  return db
    .select({
      role: agentMessages.role,
      content: agentMessages.content,
    })
    .from(agentMessages)
    .where(eq(agentMessages.projectId, projectId))
    .orderBy(desc(agentMessages.createdAt), desc(agentMessages.id))
    .limit(AGENT_PROMPT_HISTORY_LIMIT);
}

export async function loadRecentAgentMessageHistory(projectId: string) {
  const messages = await createRecentAgentMessageHistoryQuery(projectId);
  return messages.reverse();
}

function agentMessageCursorCondition(
  cursor: AgentMessagePageCursor,
  direction: AgentMessageDirection,
) {
  return direction === "older"
    ? sql`(${agentMessages.createdAt}, ${agentMessages.id}) < (${cursor.createdAt}::timestamptz, ${cursor.id}::uuid)`
    : sql`(${agentMessages.createdAt}, ${agentMessages.id}) > (${cursor.createdAt}::timestamptz, ${cursor.id}::uuid)`;
}

export function createAgentMessagePageQuery(projectId: string, options: AgentMessagePageInput) {
  const conditions = [eq(agentMessages.projectId, projectId)];
  if (options.cursor) {
    conditions.push(agentMessageCursorCondition(options.cursor, options.direction));
  }

  const query = db
    .select({
      id: agentMessages.id,
      role: agentMessages.role,
      content: agentMessages.content,
      createdAt: agentMessages.createdAt,
      run: { runId: agentRuns.id, status: agentRuns.status },
    })
    .from(agentMessages)
    .leftJoin(agentRuns, eq(agentRuns.assistantMessageId, agentMessages.id))
    .where(and(...conditions));

  return options.direction === "older"
    ? query
        .orderBy(desc(agentMessages.createdAt), desc(agentMessages.id))
        .limit(options.limit ?? AGENT_MESSAGE_PAGE_LIMIT)
    : query
        .orderBy(asc(agentMessages.createdAt), asc(agentMessages.id))
        .limit(options.limit ?? AGENT_MESSAGE_PAGE_LIMIT);
}

export async function loadAgentMessagePage(
  projectId: string,
  options: AgentMessagePageInput,
): Promise<AgentMessagePage> {
  const limit = Math.min(
    Math.max(options.limit ?? AGENT_MESSAGE_PAGE_LIMIT, 1),
    AGENT_MESSAGE_PAGE_LIMIT_MAX,
  );
  const raw = await createAgentMessagePageQuery(projectId, { ...options, limit: limit + 1 });
  const hasMore = raw.length > limit;
  const pageRows = raw.slice(0, limit);
  const edge = pageRows[pageRows.length - 1];
  const nextCursor: AgentMessagePageCursor | null =
    edge && hasMore ? { createdAt: edge.createdAt.toISOString(), id: edge.id } : null;

  return {
    messages: (options.direction === "older" ? [...pageRows].reverse() : pageRows).map(
      (message) => {
        const block = message.content.flatMap((segment) => {
          if (segment.type !== "action") return [];
          const reason = agentSubscriptionRequiredSchema.safeParse({
            ...segment.action.errorDetails,
            code: segment.action.errorCode,
          });
          return reason.success ? [reason.data] : [];
        })[0];
        return {
          ...message,
          run: message.run ? { ...message.run, ...(block ? { reason: block } : {}) } : undefined,
        };
      },
    ),
    nextCursor,
    hasMore,
  };
}
