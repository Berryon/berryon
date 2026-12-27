import {
  type AgentRunState,
  agentInsufficientBalanceSchema,
  MAX_AGENT_RUN_STEERS,
} from "@repo/shared";
import { and, asc, desc, eq, sql } from "drizzle-orm";
import { db } from "../../db";
import { agentMessages, agentRuns } from "../../db/schema";

import {
  formatHistoryMessageContent,
  HISTORY_TOKEN_BUDGET,
  historyTokenBound,
} from "./prompt-messages";

const PROMPT_HISTORY_PAGE_SIZE = 80;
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

export function createRecentAgentMessageHistoryQuery(
  projectId: string,
  cursor?: AgentMessagePageCursor,
  limit = PROMPT_HISTORY_PAGE_SIZE,
) {
  return db
    .select({
      id: agentMessages.id,
      userId: agentMessages.userId,
      timestamp: sql<string>`${agentMessages.createdAt}::text`,
      role: agentMessages.role,
      content: agentMessages.content,
    })
    .from(agentMessages)
    .where(
      and(
        eq(agentMessages.projectId, projectId),
        cursor && agentMessageCursorCondition(cursor, "older"),
      ),
    )
    .orderBy(desc(agentMessages.createdAt), desc(agentMessages.id))
    .limit(limit);
}

export async function loadRecentAgentMessageHistory(
  projectId: string,
  userId?: string,
  languageOnly = false,
) {
  const messages = [];
  let cursor: AgentMessagePageCursor | undefined;
  let remaining = HISTORY_TOKEN_BUDGET;
  while (remaining > 0) {
    const page = await createRecentAgentMessageHistoryQuery(
      projectId,
      cursor,
      languageOnly ? MAX_AGENT_RUN_STEERS + 3 : PROMPT_HISTORY_PAGE_SIZE,
    );
    for (const row of page) {
      messages.push(row);
      const text = formatHistoryMessageContent(
        row.role === "user" ? "user" : "assistant",
        row.content,
      );
      if (text.trim()) remaining -= historyTokenBound(text);
      if (remaining <= 0) break;
    }
    const last = page.at(-1);
    if (!last || page.length < PROMPT_HISTORY_PAGE_SIZE) break;
    cursor = { createdAt: last.timestamp, id: last.id };
  }
  let earlierLanguage: { tag: string; explicit: boolean } | undefined;
  const hasCheckpoint = messages.some(
    (m) =>
      m.role === "user" &&
      m.userId === userId &&
      m.content[0] &&
      "conversationLanguage" in m.content[0],
  );
  if (
    userId &&
    !hasCheckpoint &&
    (remaining <= 0 || (languageOnly && messages.length >= MAX_AGENT_RUN_STEERS + 3))
  ) {
    const [prior] = await db
      .select({
        state: sql<{
          tag: string;
          explicit: boolean;
        }>`${agentMessages.content}->0->'conversationLanguage'`,
      })
      .from(agentMessages)
      .where(
        and(
          eq(agentMessages.projectId, projectId),
          eq(agentMessages.userId, userId),
          eq(agentMessages.role, "user"),
          sql`${agentMessages.content}->0->'conversationLanguage' is not null`,
        ),
      )
      .orderBy(desc(agentMessages.createdAt), desc(agentMessages.id))
      .limit(1);
    earlierLanguage = prior?.state;
  }
  return { messages: messages.reverse(), earlierLanguage };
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
          const reason = agentInsufficientBalanceSchema.safeParse({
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
