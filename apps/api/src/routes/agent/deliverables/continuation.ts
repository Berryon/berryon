import { randomUUID } from "node:crypto";
import { legacyCreditsToMicroUsd } from "@repo/shared";
import { and, asc, eq, isNull, lte, or, sql } from "drizzle-orm";
import { db } from "../../../db";
import {
  agentEvents,
  deliverableAttempts,
  deliverables,
  generationTasks,
  projects,
} from "../../../db/schema";
import type { Attempt, Pack } from "../../../db/schema-deliverables";
import { env } from "../../../env";
import { designEvalModelFetch } from "../../../lib/agent-model/design-eval-limits";
import { AgentRunUsageMeter } from "../../../lib/agent-model/usage-meter";
import { getByokOverridesForUser } from "../../../lib/byok-store";
import { resumeDesktopRun } from "../../../lib/desktop-ai-routing";
import { desktopAccountMissing } from "../../../lib/desktop-cloud-session";
import {
  GenerationTaskSubmissionError,
  submitGenerationTask,
} from "../../../lib/generation-task-service";
import { appLogger } from "../../../lib/logger";
import { getDefaultAIService } from "../../../middleware/services";
import { createMastraModel, DEFAULT_AGENT_V2_MODEL } from "../mastra-model";
import {
  claimTool,
  lockPack,
  publishProgress,
  reconcile,
  type Scope,
  statusTx,
  verifyClaimInputs,
} from "./ledger";
import { runSlotTurn } from "./native-turn";
import { isDeliverablesEnabled, reject, requireEnabled } from "./plan";
import { describeProgress, type PackProgress } from "./progress";
import { nextEligible } from "./slot-plan";

const LEASE_MS = 120_000;
const scopeOf = (p: Pack): Scope => ({
  deliverableId: p.id,
  userId: p.userId,
  projectId: p.projectId,
});
async function leaseOne() {
  return db.transaction(async (tx) => {
    const [row] = await tx
      .select({ pack: deliverables })
      .from(deliverables)
      .innerJoin(
        projects,
        and(
          eq(projects.id, deliverables.projectId),
          eq(projects.userId, deliverables.userId),
          isNull(projects.deletedAt),
        ),
      )
      .where(
        and(
          lte(deliverables.dueAt, sql`now()`),
          or(isNull(deliverables.leaseUntil), lte(deliverables.leaseUntil, sql`now()`)),
        ),
      )
      .orderBy(asc(deliverables.dueAt))
      .limit(1)
      .for("update", { of: deliverables, skipLocked: true });
    if (!row) return;
    const lease = randomUUID();
    await tx
      .update(deliverables)
      .set({ lease, leaseUntil: new Date(Date.now() + LEASE_MS) })
      .where(eq(deliverables.id, row.pack.id));
    return { scope: scopeOf(row.pack), lease };
  });
}
async function admit(pack: Pack, attempt: Attempt, lease: string) {
  // The predicted task ID and the exact request survive a process exit before dispatch returns.
  const [task] = await db
    .select({ id: generationTasks.id })
    .from(generationTasks)
    .where(
      and(
        eq(generationTasks.id, attempt.id),
        eq(generationTasks.idempotencyKey, attempt.idempotencyKey),
        eq(generationTasks.userId, pack.userId),
        eq(generationTasks.projectId, pack.projectId),
      ),
    );
  if (task) return;
  requireEnabled();
  await submitGenerationTask(
    {
      ...attempt.request,
      metadata: attempt.metadata,
      userId: pack.userId,
      projectId: pack.projectId,
      source: "agent",
      aiService: getDefaultAIService(),
    },
    {
      taskId: attempt.id,
      idempotencyKey: attempt.idempotencyKey,
      approvedMicroUsd: attempt.microUsd ?? legacyCreditsToMicroUsd(attempt.credits),
      beforeReserve: async (tx) => {
        requireEnabled();
        const current = await lockPack(tx, scopeOf(pack));
        const activeSlot = current.slots.find(
          (slot) =>
            slot.key === attempt.slotKey &&
            slot.state === "running" &&
            slot.attempt === attempt.number,
        );
        if (
          current.lease !== lease ||
          !current.leaseUntil ||
          current.leaseUntil <= new Date() ||
          !activeSlot
        )
          reject("Stale continuation", "STALE_LEASE", 409);
        await verifyClaimInputs(tx, current, activeSlot, attempt);
        const [live] = await tx
          .select({ id: projects.id })
          .from(projects)
          .where(
            and(
              eq(projects.id, pack.projectId),
              eq(projects.userId, pack.userId),
              isNull(projects.deletedAt),
            ),
          )
          .for("share");
        if (!live) reject("Project unavailable", "NOT_FOUND", 404);
        const origin = attempt.metadata.agent!;
        await tx.insert(agentEvents).values({
          runId: pack.id,
          userId: pack.userId,
          projectId: pack.projectId,
          type: "tool_status",
          payload: {
            toolCallId: origin.toolCallId,
            toolName: "generate_image",
            status: "pending",
            taskId: attempt.id,
            taskStatus: "queued",
            costsCredits: true,
          },
        });
      },
    },
  );
}

type Turn = typeof nativeTurn;
async function nativeTurn(
  pack: Pack,
  slotKey: string,
  execute: (input: unknown, callId: string) => Promise<void>,
  progress: PackProgress,
) {
  // A deliverable is an Agent run, so its slot turns bill to that run.
  const config = new AgentRunUsageMeter(pack.id).model(
    createMastraModel(DEFAULT_AGENT_V2_MODEL, env, {
      byok: await getByokOverridesForUser(pack.userId),
      fetchModel: designEvalModelFetch(pack.userId),
    }),
    "deliverable_turn",
  );
  await runSlotTurn(pack, slotKey, execute, config, progress);
}
export async function consumeDeliverable(turn: Turn = nativeTurn, submit: typeof admit = admit) {
  const job = await leaseOne();
  if (!job) return false;
  const { scope, lease } = job;
  return resumeDesktopRun(scope.deliverableId, () => continueLease(scope, lease, turn, submit));
}
async function continueLease(scope: Scope, lease: string, turn: Turn, submit: typeof admit) {
  let slotKey: string | undefined;
  let dueAt: Date | null = new Date(Date.now() + 30_000);
  let failure: unknown;
  try {
    if (desktopAccountMissing()) return true;
    const { pack, progress } = await db.transaction(async (tx) => {
      const pack = await lockPack(tx, scope);
      await reconcile(tx, pack);
      return {
        pack,
        progress: nextEligible(pack.slots) ? describeProgress(await statusTx(tx, pack)) : null,
      };
    });
    let current = pack.slots.find((s) => s.state === "running");
    if (!current) {
      const next = nextEligible(pack.slots);
      if (!next || !progress) {
        dueAt = null;
        return true;
      }
      if (process.env.AGENT_DELIVERABLE_SKILLS_ENABLED !== "true") return true;
      slotKey = next.key;
      let called = false;
      await turn(
        pack,
        next.key,
        async (input, callId) => {
          await claimTool(scope, lease, input, callId);
          called = true;
        },
        progress,
      );
      if (!called) throw new Error("Agent did not claim the eligible slot");
      current = next;
    }
    slotKey = current.key;
    const [attempt] = await db
      .select()
      .from(deliverableAttempts)
      .where(
        and(
          eq(deliverableAttempts.deliverableId, pack.id),
          eq(deliverableAttempts.slotKey, current.key),
          eq(deliverableAttempts.number, current.attempt),
        ),
      );
    if (!attempt) throw new Error("Expected persisted slot attempt");
    if (process.env.AGENT_DELIVERABLE_SKILLS_ENABLED === "true") await submit(pack, attempt, lease);
  } catch (error) {
    failure = error;
    appLogger.warn(
      { err: error, deliverableId: scope.deliverableId },
      "Deliverable continuation interrupted",
    );
  } finally {
    await db.transaction(async (tx) => {
      const pack = await lockPack(tx, scope);
      if (pack.lease !== lease) return;
      await reconcile(tx, pack);
      const slot = pack.slots.find((s) => s.key === slotKey);
      let failures = pack.modelFailures;
      if (failure && slot && (slot.state === "pending" || slot.state === "running")) {
        // Unknown admission outcomes keep the exact claim runnable. Only a definite rejection
        // before creation may release it for a separately authorized attempt.
        const [admitted] = await tx
          .select({ id: generationTasks.id })
          .from(generationTasks)
          .innerJoin(deliverableAttempts, eq(deliverableAttempts.id, generationTasks.id))
          .where(
            and(
              eq(deliverableAttempts.deliverableId, pack.id),
              eq(deliverableAttempts.slotKey, slot.key),
              eq(deliverableAttempts.number, slot.attempt),
              eq(generationTasks.userId, pack.userId),
              eq(generationTasks.projectId, pack.projectId),
            ),
          );
        if (!admitted) {
          const rejected =
            failure instanceof GenerationTaskSubmissionError &&
            failure.status < 500 &&
            failure.status !== 429 &&
            failure.code !== "STALE_LEASE" &&
            failure.code !== "LIMIT_REACHED";
          if (slot.state === "pending") failures++;
          if (rejected || failures >= 3) {
            slot.state = "paused";
            slot.failureReason =
              failure instanceof Error ? failure.message : "Agent continuation failed";
            await tx
              .update(deliverableAttempts)
              .set({ failureReason: slot.failureReason, settledAt: new Date() })
              .where(
                and(
                  eq(deliverableAttempts.deliverableId, pack.id),
                  eq(deliverableAttempts.slotKey, slot.key),
                  eq(deliverableAttempts.number, slot.attempt),
                ),
              );
            await publishProgress(tx, pack);
          }
        }
      }
      if (
        nextEligible(pack.slots) &&
        !failure &&
        !desktopAccountMissing() &&
        process.env.AGENT_DELIVERABLE_SKILLS_ENABLED === "true"
      )
        dueAt = new Date();
      if (!nextEligible(pack.slots) && !pack.slots.some((s) => s.state === "running")) dueAt = null;
      await tx
        .update(deliverables)
        .set({ slots: pack.slots, modelFailures: failures, lease: null, leaseUntil: null, dueAt })
        .where(eq(deliverables.id, pack.id));
    });
  }
  return true;
}
export function startDeliverableSweep(running: () => boolean = () => true) {
  let active = false;
  const timer = setInterval(async () => {
    if (!running() || active || !isDeliverablesEnabled()) return;
    active = true;
    try {
      for (let i = 0; i < 8; i++) {
        if (!running() || !(await consumeDeliverable())) break;
      }
    } catch (err) {
      appLogger.error({ err }, "Deliverable recovery failed");
    } finally {
      active = false;
    }
  }, 5_000);
  timer.unref();
  return timer;
}
