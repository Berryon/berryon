import type {
  AgentContextInput,
  AgentGenerationOverrides,
  AgentMessageSegment,
  AgentSkillDefinition,
  AgentSteeringApplied,
  MoodboardContext,
} from "@repo/shared";
import { and, asc, desc, eq, inArray } from "drizzle-orm";
import { db } from "../../db";
import { agentEvents, agentMessages, agentRunInputs, agentRuns } from "../../db/schema";
import { AgentSteeringError, type AgentSteeringScope } from "./agent-steering-persistence";
import { normalizeSkillSnapshot } from "./skill-registry";

export interface PreparedAgentSteerInput {
  id: string;
  clientSubmissionId: string;
  message: string;
  persistedContent: AgentMessageSegment[];
  canvasContext: AgentContextInput;
  referenceImages: string[];
  selectedSkill?: AgentSkillDefinition;
  generationOverrides?: AgentGenerationOverrides;
  moodboardContext?: MoodboardContext;
}

export interface AgentSteeringController {
  open(): Promise<void>;
  takePending(): Promise<PreparedAgentSteerInput[]>;
  markApplied(ids: string[], stepIndex: number): Promise<AgentSteeringApplied[]>;
  closeOrDrain(): Promise<boolean>;
  close(): Promise<void>;
}

export function createAgentSteeringController(scope: AgentSteeringScope): AgentSteeringController {
  const runScope = and(
    eq(agentRuns.id, scope.runId),
    eq(agentRuns.projectId, scope.projectId),
    eq(agentRuns.userId, scope.userId),
  );
  const pendingScope = and(
    eq(agentRunInputs.runId, scope.runId),
    eq(agentRunInputs.status, "accepted"),
  );
  let closed = false;
  let closePromise: Promise<void> | null = null;
  return {
    async open() {
      closed = false;
      closePromise = null;
      await db.transaction(async (tx) => {
        const [run] = await tx.select().from(agentRuns).where(runScope).for("update");
        if (run?.status !== "running") throw new AgentSteeringError("closed");
        await tx.update(agentRuns).set({ acceptsSteering: true }).where(runScope);
      });
    },
    async takePending() {
      return db.transaction(async (tx) => {
        const [run] = await tx.select().from(agentRuns).where(runScope).for("update");
        if (run?.status !== "running" || !run.acceptsSteering) return [];
        const rows = await tx
          .select()
          .from(agentRunInputs)
          .where(pendingScope)
          .orderBy(asc(agentRunInputs.sequence));
        return rows.map((row) => ({
          id: row.id,
          clientSubmissionId: row.clientSubmissionId,
          message: row.message,
          persistedContent: row.persistedContent,
          canvasContext: row.canvasContext,
          referenceImages: row.referenceImages,
          ...(row.skillSnapshot
            ? { selectedSkill: normalizeSkillSnapshot(row.skillSnapshot) }
            : {}),
          ...(row.generationOverrides ? { generationOverrides: row.generationOverrides } : {}),
          ...(row.moodboardContext ? { moodboardContext: row.moodboardContext } : {}),
        }));
      });
    },
    async markApplied(ids, stepIndex) {
      if (ids.length === 0) return [];
      if (!Number.isSafeInteger(stepIndex) || stepIndex < 0)
        throw new Error("Invalid steering step index");
      return db.transaction(async (tx) => {
        const [run] = await tx.select().from(agentRuns).where(runScope).for("update");
        if (run?.status !== "running" || !run.acceptsSteering)
          throw new AgentSteeringError("closed");
        const rows = await tx
          .select()
          .from(agentRunInputs)
          .where(and(eq(agentRunInputs.runId, scope.runId), inArray(agentRunInputs.id, ids)))
          .orderBy(asc(agentRunInputs.sequence));
        if (rows.length !== new Set(ids).size) throw new AgentSteeringError("not_found");
        const events: AgentSteeringApplied[] = [];
        for (const row of rows) {
          if (row.status === "applied") {
            if (!row.userMessageId || !row.appliedAt || row.stepIndex === null)
              throw new Error("Applied steering message is missing");
            events.push({
              inputId: row.id,
              clientSubmissionId: row.clientSubmissionId,
              userMessageId: row.userMessageId,
              stepIndex: row.stepIndex,
              content: row.persistedContent,
              createdAt: row.appliedAt.toISOString(),
            });
            continue;
          }
          // Keep FIFO history ordering even when multiple inputs are applied in one millisecond.
          const [lastMessage] = await tx
            .select({ createdAt: agentMessages.createdAt })
            .from(agentMessages)
            .where(eq(agentMessages.projectId, scope.projectId))
            .orderBy(desc(agentMessages.createdAt))
            .limit(1);
          const createdAt = new Date(
            Math.max(Date.now(), (lastMessage?.createdAt.getTime() ?? 0) + 1),
          );
          const [message] = await tx
            .insert(agentMessages)
            .values({
              projectId: scope.projectId,
              userId: scope.userId,
              role: "user",
              content: row.persistedContent,
              createdAt,
            })
            .returning({ id: agentMessages.id });
          await tx
            .update(agentRunInputs)
            .set({ status: "applied", userMessageId: message.id, appliedAt: createdAt, stepIndex })
            .where(eq(agentRunInputs.id, row.id));
          const payload = {
            inputId: row.id,
            clientSubmissionId: row.clientSubmissionId,
            userMessageId: message.id,
            stepIndex,
            content: row.persistedContent,
            createdAt: createdAt.toISOString(),
          };
          await tx.insert(agentEvents).values({ ...scope, type: "steering_applied", payload });
          events.push(payload);
        }
        return events;
      });
    },
    async closeOrDrain() {
      return db.transaction(async (tx) => {
        const [run] = await tx.select().from(agentRuns).where(runScope).for("update");
        if (run?.status !== "running" || !run.acceptsSteering) return false;
        const [pending] = await tx
          .select({ id: agentRunInputs.id })
          .from(agentRunInputs)
          .where(pendingScope)
          .limit(1);
        if (pending) return true;
        await tx.update(agentRuns).set({ acceptsSteering: false }).where(runScope);
        closed = true;
        return false;
      });
    },
    close() {
      if (closed) return Promise.resolve();
      if (!closePromise) {
        closePromise = db
          .transaction(async (tx) => {
            const [run] = await tx.select().from(agentRuns).where(runScope).for("update");
            if (run) await tx.update(agentRuns).set({ acceptsSteering: false }).where(runScope);
          })
          .then(() => {
            closed = true;
          })
          .catch((error) => {
            closePromise = null;
            throw error;
          });
      }
      return closePromise;
    },
  };
}
