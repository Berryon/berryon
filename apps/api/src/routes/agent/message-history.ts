import { asc, desc, eq } from "drizzle-orm";
import { db } from "../../db";
import { agentMessages } from "../../db/schema";

const AGENT_PROMPT_HISTORY_LIMIT = 20;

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

export function createAgentMessageHistoryQuery(projectId: string) {
  return db
    .select({
      id: agentMessages.id,
      role: agentMessages.role,
      content: agentMessages.content,
      createdAt: agentMessages.createdAt,
    })
    .from(agentMessages)
    .where(eq(agentMessages.projectId, projectId))
    .orderBy(asc(agentMessages.createdAt), asc(agentMessages.id));
}

export async function loadAgentMessageHistory(projectId: string) {
  return createAgentMessageHistoryQuery(projectId);
}
