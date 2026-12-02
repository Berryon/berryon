import { type AgentSteerInput, MAX_AGENT_PENDING_STEERS, MAX_AGENT_RUN_STEERS } from "@repo/shared";
import { and, asc, eq, sql } from "drizzle-orm";
import { db } from "../../db";
import { agentRunInputs, agentRuns } from "../../db/schema";
import { admitAgentTurn, lockAgentChatQuota } from "../../lib/agent-chat-rate-limit";

export interface AgentSteeringScope {
  runId: string;
  projectId: string;
  userId: string;
}

export class AgentSteeringError extends Error {
  constructor(public readonly reason: "not_found" | "closed" | "limit" | "submission_conflict") {
    super(reason);
  }
}

export function serializeAgentSteerInput(row: typeof agentRunInputs.$inferSelect): AgentSteerInput {
  return {
    id: row.id,
    runId: row.runId,
    clientSubmissionId: row.clientSubmissionId,
    status: row.status,
    content: row.content,
    userMessageId: row.userMessageId,
    createdAt: row.createdAt.toISOString(),
    appliedAt: row.appliedAt?.toISOString() ?? null,
  };
}

export async function acceptAgentSteering(
  input: Omit<
    typeof agentRunInputs.$inferInsert,
    "id" | "sequence" | "status" | "userMessageId" | "stepIndex" | "createdAt" | "appliedAt"
  >,
) {
  return db.transaction(async (tx) => {
    // Share the chat submission lock so changing intent cannot create a second paid run.
    await tx.execute(
      sql`SELECT pg_advisory_xact_lock(hashtextextended(${`${input.userId}:${input.projectId}:${input.clientSubmissionId}`}, 0))`,
    );
    await lockAgentChatQuota(tx, input.userId);
    const [run] = await tx
      .select()
      .from(agentRuns)
      .where(
        and(
          eq(agentRuns.id, input.runId),
          eq(agentRuns.projectId, input.projectId),
          eq(agentRuns.userId, input.userId),
        ),
      )
      .for("update");
    if (!run) throw new AgentSteeringError("not_found");
    const [existing] = await tx
      .select()
      .from(agentRunInputs)
      .where(
        and(
          eq(agentRunInputs.userId, input.userId),
          eq(agentRunInputs.projectId, input.projectId),
          eq(agentRunInputs.clientSubmissionId, input.clientSubmissionId),
        ),
      );
    if (existing) {
      if (existing.runId !== input.runId) throw new AgentSteeringError("submission_conflict");
      return { input: serializeAgentSteerInput(existing), duplicate: true };
    }
    const [chatSubmission] = await tx
      .select({ id: agentRuns.id })
      .from(agentRuns)
      .where(
        and(
          eq(agentRuns.userId, input.userId),
          eq(agentRuns.projectId, input.projectId),
          eq(agentRuns.clientSubmissionId, input.clientSubmissionId),
        ),
      );
    if (chatSubmission) throw new AgentSteeringError("submission_conflict");
    if (run.status !== "running" || !run.acceptsSteering) throw new AgentSteeringError("closed");
    const rows = await tx
      .select({ status: agentRunInputs.status })
      .from(agentRunInputs)
      .where(eq(agentRunInputs.runId, input.runId));
    if (
      rows.length >= MAX_AGENT_RUN_STEERS ||
      rows.filter((row) => row.status === "accepted").length >= MAX_AGENT_PENDING_STEERS
    ) {
      throw new AgentSteeringError("limit");
    }
    await admitAgentTurn(tx, input.userId, "steer");
    const [accepted] = await tx.insert(agentRunInputs).values(input).returning();
    return { input: serializeAgentSteerInput(accepted), duplicate: false };
  });
}

export async function listAgentSteering(scope: AgentSteeringScope) {
  return db.transaction(async (tx) => {
    const [run] = await tx
      .select({ status: agentRuns.status, acceptsSteering: agentRuns.acceptsSteering })
      .from(agentRuns)
      .where(
        and(
          eq(agentRuns.id, scope.runId),
          eq(agentRuns.projectId, scope.projectId),
          eq(agentRuns.userId, scope.userId),
        ),
      )
      .for("update");
    if (!run) throw new AgentSteeringError("not_found");
    const rows = await tx
      .select()
      .from(agentRunInputs)
      .where(eq(agentRunInputs.runId, scope.runId))
      .orderBy(asc(agentRunInputs.sequence))
      .limit(MAX_AGENT_RUN_STEERS);
    return { runId: scope.runId, ...run, inputs: rows.map(serializeAgentSteerInput) };
  });
}
