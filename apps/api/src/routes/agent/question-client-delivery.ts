import { randomUUID } from "node:crypto";
import { agentActionSchema } from "@repo/shared";
import { and, eq, isNull, sql } from "drizzle-orm";
import { z } from "zod";
import { db } from "../../db";
import { agentEvents, agentRunQuestions, agentRuns } from "../../db/schema";
import type { AgentQuestionScope } from "./agent-question-persistence";
import type { RunMastraAgentRuntimeParams } from "./mastra-runtime-types";

type RuntimeStream = RunMastraAgentRuntimeParams["stream"];
type StreamEvent = Parameters<RuntimeStream["writeSSE"]>[0];
type DeliveryEvent = { event: "action" | "generation_clearance_required"; data: string };
type Delivery = {
  id: string;
  payload: DeliveryEvent;
  toolCallId?: string;
  expiresAt: number;
  claimId?: string;
};

type Tx = Parameters<Parameters<typeof db.transaction>[0]>[0];
const clearanceSchema = z.object({ toolName: z.string().min(1) });

function notification(scope: AgentQuestionScope, id: string) {
  return { id, projectId: scope.projectId, runId: scope.runId, questionId: scope.questionId };
}

function activeQuestion(scope: AgentQuestionScope, connection: Pick<Tx, "select">) {
  return connection
    .select({
      deliveries: sql<
        Delivery[]
      >`coalesce(${agentRunQuestions.context}->'clientDeliveries', '[]'::jsonb)`,
      clearanceSessionId: sql<string | null>`${agentRunQuestions.context}->>'clearanceSessionId'`,
    })
    .from(agentRunQuestions)
    .innerJoin(agentRuns, eq(agentRunQuestions.runId, agentRuns.id))
    .where(
      and(
        eq(agentRunQuestions.id, scope.questionId),
        eq(agentRuns.id, scope.runId),
        eq(agentRuns.projectId, scope.projectId),
        eq(agentRuns.userId, scope.userId),
        eq(agentRuns.status, "running"),
        isNull(agentRuns.stagedQuestion),
        eq(agentRunQuestions.status, "answered"),
        eq(agentRunQuestions.needsContinuation, true),
        eq(agentRunQuestions.attempts, 1),
      ),
    );
}

async function saveDeliveries(tx: Tx, questionId: string, deliveries: Delivery[]) {
  await tx
    .update(agentRunQuestions)
    .set({
      context: sql`jsonb_set(${agentRunQuestions.context}, '{clientDeliveries}', ${JSON.stringify(deliveries)}::jsonb)`,
    })
    .where(eq(agentRunQuestions.id, questionId));
}

function interactiveDelivery(scope: AgentQuestionScope, event: StreamEvent): Delivery | null {
  if (event.event === "generation_clearance_required") {
    clearanceSchema.parse(JSON.parse(event.data));
    return {
      id: randomUUID(),
      payload: { event: event.event, data: event.data },
      expiresAt: Date.now() + 90_000,
    };
  }
  if (event.event !== "action") return null;
  const action = agentActionSchema.parse(JSON.parse(event.data));
  // Submitted generation tasks already have durable task IDs and appear in message history.
  if (action._type === "generation_task_submitted") {
    if (action.projectId !== scope.projectId) throw new Error("Generation task project mismatch");
    return null;
  }
  if (
    !("toolCallId" in action) ||
    !action.toolCallId ||
    action.runId !== scope.runId ||
    action.projectId !== scope.projectId
  ) {
    throw new Error("Canvas action does not belong to this question continuation");
  }
  return {
    id: randomUUID(),
    payload: { event: event.event, data: event.data },
    toolCallId: action.toolCallId,
    expiresAt: Date.now() + 30_000,
  };
}

export function questionResponseStream(
  scope: AgentQuestionScope,
  client: RuntimeStream,
): RuntimeStream {
  return {
    // The accepted continuation has its own deadline and can outlive its original HTTP client.
    aborted: false,
    onAbort: () => {},
    async writeSSE(event) {
      const delivery = interactiveDelivery(scope, event);
      if (delivery) {
        const id = await db.transaction(async (tx) => {
          const [question] = await activeQuestion(scope, tx).for("update", {
            of: agentRunQuestions,
          });
          if (!question) throw new Error("Question continuation is no longer active");
          const existing =
            delivery.toolCallId &&
            question.deliveries.find((item) => item.toolCallId === delivery.toolCallId);
          if (existing) return existing.id;
          await saveDeliveries(tx, scope.questionId, [...question.deliveries, delivery]);
          return delivery.id;
        });
        event = {
          event: "question_client_delivery",
          data: JSON.stringify(notification(scope, id)),
        };
      }
      if (!client.aborted) await client.writeSSE(event).catch(() => {});
    },
  };
}

export async function listQuestionClientDeliveries(scope: AgentQuestionScope) {
  const [question] = await activeQuestion(scope, db);
  return (question?.deliveries ?? [])
    .filter((delivery) => !delivery.claimId && delivery.expiresAt > Date.now())
    .map((delivery) => notification(scope, delivery.id));
}

export async function claimQuestionClientDelivery(
  scope: AgentQuestionScope,
  id: string,
  claimId: string,
  sessionId?: string,
): Promise<(DeliveryEvent & { remainingMs: number }) | null> {
  const claimed = await db.transaction(async (tx) => {
    const [question] = await activeQuestion(scope, tx).for("update", { of: agentRunQuestions });
    const delivery = question?.deliveries.find((item) => item.id === id);
    if (!delivery || delivery.expiresAt <= Date.now()) return null;
    if (delivery.claimId && delivery.claimId !== claimId) return null;
    if (
      delivery.payload.event === "generation_clearance_required" &&
      question.clearanceSessionId !== sessionId
    ) {
      return null;
    }
    if (delivery.toolCallId) {
      const [terminal] = await tx
        .select({ id: agentEvents.id })
        .from(agentEvents)
        .where(
          and(
            eq(agentEvents.runId, scope.runId),
            eq(agentEvents.projectId, scope.projectId),
            eq(agentEvents.userId, scope.userId),
            eq(agentEvents.type, "tool_status"),
            sql`${agentEvents.payload}->>'toolCallId' = ${delivery.toolCallId}`,
            sql`${agentEvents.payload}->>'status' in ('success', 'error')`,
          ),
        )
        .limit(1);
      if (terminal) return null;
    }
    // A retry may retrieve its lost claim response. A different tab must never repeat the edit.
    if (!delivery.claimId) {
      delivery.claimId = claimId;
      await saveDeliveries(tx, scope.questionId, question.deliveries);
    }
    return delivery;
  });
  if (!claimed) return null;
  const remainingMs = claimed.expiresAt - Date.now();
  return remainingMs > 0 ? { ...claimed.payload, remainingMs } : null;
}
