import { sql } from "drizzle-orm";
import type { Context } from "hono";
import { db } from "../db";
import { agentRuns, securityEvents } from "../db/schema";
import { errors } from "./response";
import { getSecurityPolicyOverrides } from "./security-policy-registry";

const MAX_TURNS = 30;
const windowStart = sql`statement_timestamp() - interval '1 hour'`;
const ADMISSION_EVENT = "agent_chat_admission";
type Transaction = Parameters<Parameters<typeof db.transaction>[0]>[0];

export class AgentChatRateLimitError extends Error {
  constructor(readonly retryAfterSeconds: number) {
    super("Too many requests");
  }
  response(c: Context) {
    c.header("Retry-After", String(this.retryAfterSeconds));
    return errors.tooManyRequests(c);
  }
}

export async function agentChatRateLimit(userId: string, reader: Transaction | typeof db = db) {
  const maxTurns = Math.max(
    1,
    getSecurityPolicyOverrides().rateLimit?.getAgentChatMaxTurnsPerHour?.() ?? MAX_TURNS,
  );
  // Both sources have a (user_id, created_at) index. One snapshot also makes a
  // concurrent history clear visible as either a run or its receipt, exactly once.
  const [boundary] = await reader.execute<{ retry: number }>(sql`
    select ceil(extract(epoch from (created_at - (${windowStart}))))::integer as retry
    from (
      select created_at from ${agentRuns} where user_id = ${userId} and created_at > ${windowStart}
      union all
      select created_at from ${securityEvents} where user_id = ${userId}
        and event = ${ADMISSION_EVENT} and created_at > ${windowStart}
    ) turns order by created_at desc offset ${maxTurns - 1} limit 1
  `);
  return boundary ? new AgentChatRateLimitError(boundary.retry) : null;
}

// Acquire before run row locks. Hold through the durable admission write or rollback.
export async function lockAgentChatQuota(tx: Transaction, userId: string) {
  await tx.execute(
    sql`select pg_advisory_xact_lock(hashtextextended(${`agent-chat:${userId}`}, 0))`,
  );
}

export async function admitAgentTurn(
  tx: Transaction,
  userId: string,
  kind: "run" | "steer" | "answer",
) {
  const limit = await agentChatRateLimit(userId, tx);
  if (limit) throw limit;
  // A chat is counted by its run row. Steering and answers continue an existing run.
  if (kind !== "run") {
    await tx
      .insert(securityEvents)
      .values({ userId, event: ADMISSION_EVENT, outcome: "allowed", source: kind });
  }
}

export async function retainClearedRunAdmissions(
  tx: Transaction,
  userId: string,
  projectId: string,
) {
  // Preserve only the original accounting timestamps while clearing the conversation.
  await tx.execute(sql`
    insert into ${securityEvents} (user_id, created_at, event, outcome, source)
    select user_id, created_at, ${ADMISSION_EVENT}, 'allowed', 'cleared_run'
    from ${agentRuns}
    where user_id = ${userId} and project_id = ${projectId} and created_at > ${windowStart}
  `);
}
