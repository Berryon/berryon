/**
 * Agent run billing.
 *
 * An Agent run is charged what DeepSeek charges for it at public list price:
 * every main model step (`agent_steps.usage`), every auxiliary model call and
 * every standalone web search or fetch request (`agent_run_usage`). Each call
 * is priced at the rates in force when it ran.
 *
 * A step that Berryon's own output checks rejected (`response_content.discarded`,
 * or a Mastra processor retry) is not charged. Its usage stays on the step and
 * is listed in the ledger metadata as `excludedSteps` for audit.
 *
 * Settlement happens once, when the run reaches a terminal status, and writes
 * one `agent_run` ledger entry with a per-step breakdown. A run that pauses
 * for a question is still non-terminal, so it is billed once when it finally
 * completes, fails or is cancelled. Idempotency comes from
 * `agent_runs.billing_status`, read and updated under the run's row lock.
 * Usage recorded after settlement (a background memory compaction, a
 * deliverable slot turn) is settled later in its own `agent_run` entry.
 *
 * Self-host has no balance: nothing is recorded, charged or written.
 */

import {
  type AgentRunStatus,
  type AgentRunTerminalStatus,
  chargedMicroUsdFromSupplierNanoUsd,
  type DeepSeekCallPrice,
  priceDeepSeekCall,
  priceDeepSeekWebRequests,
} from "@repo/shared";
import { and, asc, eq, inArray, isNull, lt, sql } from "drizzle-orm";
import { db } from "../db";
import { type AgentRunUsageSource, agentRuns, agentRunUsage, agentSteps } from "../db/schema";
import { Sentry } from "../sentry";
import type { AgentModelIdentity, AgentModelUsage } from "./agent-model/types";
import { chargeUsageAllowingNegative, getBalanceMicroUsd } from "./balance-service";
import { appLogger } from "./logger";
import { isSelfHostMode } from "./self-host-mode";

const billingLogger = appLogger.child({ component: "agent-run-billing" });

const TERMINAL_STATUSES = [
  "completed",
  "failed",
  "cancelled",
  "limit_reached",
  "blocked",
] as const satisfies readonly AgentRunTerminalStatus[];

/** Runs that end outside the runtime (question expiry, stale-run cleanup) are swept after this. */
export const AGENT_RUN_SETTLEMENT_GRACE_MS = 10 * 60 * 1000;

const WEB_SOURCES = new Set<AgentRunUsageSource>(["web_search", "web_fetch"]);

function isTerminal(status: AgentRunStatus): status is AgentRunTerminalStatus {
  return (TERMINAL_STATUSES as readonly string[]).includes(status);
}

/** Starting a run, or continuing one after a question, needs a positive balance. */
export async function isAgentRunBalanceBlocked(userId: string): Promise<boolean> {
  if (isSelfHostMode()) return false;
  return (await getBalanceMicroUsd(userId)) <= 0;
}

export function initialAgentRunBillingStatus() {
  return isSelfHostMode() ? ("exempt" as const) : ("pending" as const);
}

type UsageJson = Record<string, unknown> | null;

function callTime(usage: UsageJson, fallback: Date): Date {
  const calledAt = typeof usage?.calledAt === "string" ? new Date(usage.calledAt) : null;
  return calledAt && !Number.isNaN(calledAt.getTime()) ? calledAt : fallback;
}

function reasoningTokens(usage: UsageJson): number | undefined {
  const value = usage?.reasoningTokens;
  return typeof value === "number" && value >= 0 ? value : undefined;
}

function breakdownLine(price: DeepSeekCallPrice, model: string | null, usage: UsageJson) {
  const reasoning = reasoningTokens(usage);
  return {
    model,
    peak: price.peak,
    cacheHitInputTokens: price.cacheHitInputTokens,
    cacheMissInputTokens: price.cacheMissInputTokens,
    outputTokens: price.outputTokens,
    ...(reasoning !== undefined ? { reasoningTokens: reasoning } : {}),
    ...(price.pricedModel ? {} : { unknownModel: true }),
    costMicroUsd: price.nanoUsd / 1_000,
  };
}

export interface AgentRunSettlement {
  chargedMicroUsd: number;
  followUp: boolean;
}

/**
 * Charges a terminal run for its unbilled usage. Returns null when there is
 * nothing to do: the run is gone, still running, exempt, from before billing,
 * or already settled with no new usage.
 */
export async function settleAgentRunCharge(runId: string): Promise<AgentRunSettlement | null> {
  if (isSelfHostMode()) return null;
  const unknownModels = new Set<string>();
  const result = await db.transaction(async (tx) => {
    const [run] = await tx
      .select({
        id: agentRuns.id,
        userId: agentRuns.userId,
        projectId: agentRuns.projectId,
        status: agentRuns.status,
        billingStatus: agentRuns.billingStatus,
        chargedMicroUsd: agentRuns.chargedMicroUsd,
      })
      .from(agentRuns)
      .where(eq(agentRuns.id, runId))
      .for("update");
    if (!run || !isTerminal(run.status)) return null;
    if (run.billingStatus !== "pending" && run.billingStatus !== "charged") return null;
    const followUp = run.billingStatus === "charged";

    const steps = followUp
      ? []
      : await tx
          .select({
            turnIndex: agentSteps.turnIndex,
            provider: agentSteps.provider,
            model: agentSteps.model,
            usage: agentSteps.usage,
            createdAt: agentSteps.createdAt,
            toolCalls: sql<number>`CASE WHEN jsonb_typeof(${agentSteps.responseContent}->'modelToolUseBlocks') = 'array' THEN jsonb_array_length(${agentSteps.responseContent}->'modelToolUseBlocks') ELSE 0 END`,
            // Steps persisted before the flag existed are recognised by their retry finish reason.
            discarded: sql<boolean>`coalesce(${agentSteps.responseContent}->>'discarded' = 'true' OR ${agentSteps.responseContent}->>'providerFinishReason' = 'retry', false)`,
          })
          .from(agentSteps)
          .where(eq(agentSteps.runId, runId))
          .orderBy(asc(agentSteps.turnIndex));
    const usageRows = await tx
      .select()
      .from(agentRunUsage)
      .where(and(eq(agentRunUsage.runId, runId), isNull(agentRunUsage.settledAt)))
      .orderBy(asc(agentRunUsage.createdAt), asc(agentRunUsage.id));
    if (followUp && usageRows.length === 0) return null;

    let totalNanoUsd = 0;
    const stepLines = [];
    const excludedSteps = [];
    for (const step of steps) {
      const price = priceDeepSeekCall({
        provider: step.provider,
        model: step.model,
        at: callTime(step.usage, step.createdAt),
        usage: step.usage,
      });
      const line = {
        turnIndex: step.turnIndex,
        ...breakdownLine(price, step.model, step.usage),
        toolCalls: Number(step.toolCalls) || 0,
      };
      if (step.discarded) {
        excludedSteps.push(line);
        continue;
      }
      if (!price.pricedModel) unknownModels.add(`${step.provider}/${step.model ?? "unknown"}`);
      totalNanoUsd += price.nanoUsd;
      stepLines.push(line);
    }

    const callLines = [];
    const webRequests = { search: 0, fetch: 0 };
    let webNanoUsd = 0;
    for (const row of usageRows) {
      if (WEB_SOURCES.has(row.source)) {
        const nanoUsd = priceDeepSeekWebRequests(row.requests, row.createdAt);
        webNanoUsd += nanoUsd;
        if (row.source === "web_search") webRequests.search += row.requests;
        else webRequests.fetch += row.requests;
        continue;
      }
      const price = priceDeepSeekCall({
        provider: row.provider,
        model: row.model,
        at: callTime(row.usage, row.createdAt),
        usage: row.usage,
      });
      if (!price.pricedModel) unknownModels.add(`${row.provider}/${row.model ?? "unknown"}`);
      totalNanoUsd += price.nanoUsd;
      callLines.push({ source: row.source, ...breakdownLine(price, row.model, row.usage) });
    }
    totalNanoUsd += webNanoUsd;
    const chargedMicroUsd = chargedMicroUsdFromSupplierNanoUsd(totalNanoUsd);

    await tx
      .update(agentRuns)
      .set({
        billingStatus: "charged",
        chargedMicroUsd: (run.chargedMicroUsd ?? 0) + chargedMicroUsd,
      })
      .where(eq(agentRuns.id, runId));
    if (usageRows.length > 0) {
      await tx
        .update(agentRunUsage)
        .set({ settledAt: new Date() })
        .where(
          inArray(
            agentRunUsage.id,
            usageRows.map((row) => row.id),
          ),
        );
    }
    if (chargedMicroUsd > 0) {
      await chargeUsageAllowingNegative(
        {
          userId: run.userId,
          amountMicroUsd: chargedMicroUsd,
          type: "agent_run",
          metadata: {
            agentRunId: run.id,
            projectId: run.projectId,
            runStatus: run.status,
            ...(followUp ? { followUp: true } : {}),
            steps: stepLines,
            ...(excludedSteps.length > 0 ? { excludedSteps } : {}),
            modelCalls: callLines,
            webRequests: { ...webRequests, costMicroUsd: webNanoUsd / 1_000 },
            ...(unknownModels.size > 0 ? { unknownModels: [...unknownModels] } : {}),
          },
        },
        tx,
      );
    }
    return { chargedMicroUsd, followUp };
  });

  for (const model of unknownModels) {
    billingLogger.error({ runId, model }, "Agent run used a model with no DeepSeek price");
    Sentry.captureMessage(`Agent run billed an unpriced model at the highest rate: ${model}`, {
      level: "error",
      fingerprint: ["agent-run-billing", "unknown-model", model],
      tags: { billing_action: "agent_run_settlement" },
      extra: { runId, model },
    });
  }
  return result;
}

/** Settles a run and logs instead of throwing, for callers on the conversation path. */
export async function settleAgentRunChargeSafely(runId: string): Promise<void> {
  try {
    await settleAgentRunCharge(runId);
  } catch (error) {
    // The sweeper retries runs that are still pending.
    billingLogger.error({ err: error, runId }, "Agent run settlement failed");
    Sentry.captureException(error, {
      fingerprint: ["agent-run-billing", "settlement-failed"],
      tags: { billing_action: "agent_run_settlement" },
      extra: { runId },
    });
  }
}

/**
 * Settles runs that ended without the runtime settling them (cancelled
 * questions, expired or stale runs, a crash) and usage recorded after a run
 * was charged. Waits a grace period so in-flight writes land first.
 */
export async function sweepAgentRunCharges(
  options: { graceMs?: number; limit?: number; now?: Date } = {},
): Promise<number> {
  if (isSelfHostMode()) return 0;
  const cutoff = new Date(
    (options.now ?? new Date()).getTime() - (options.graceMs ?? AGENT_RUN_SETTLEMENT_GRACE_MS),
  );
  const limit = options.limit ?? 50;
  const [pending, lateUsage] = await Promise.all([
    db
      .select({ id: agentRuns.id })
      .from(agentRuns)
      .where(
        and(
          eq(agentRuns.billingStatus, "pending"),
          inArray(agentRuns.status, [...TERMINAL_STATUSES]),
          lt(agentRuns.updatedAt, cutoff),
        ),
      )
      .orderBy(asc(agentRuns.updatedAt))
      .limit(limit),
    db
      .selectDistinct({ id: agentRunUsage.runId })
      .from(agentRunUsage)
      .innerJoin(agentRuns, eq(agentRuns.id, agentRunUsage.runId))
      .where(
        and(
          isNull(agentRunUsage.settledAt),
          lt(agentRunUsage.createdAt, cutoff),
          eq(agentRuns.billingStatus, "charged"),
        ),
      )
      .limit(limit),
  ]);
  const runIds = [...new Set([...pending, ...lateUsage].map((row) => row.id))];
  let settled = 0;
  for (const runId of runIds) {
    try {
      if (await settleAgentRunCharge(runId)) settled += 1;
    } catch (error) {
      billingLogger.error({ err: error, runId }, "Agent run sweep settlement failed");
    }
  }
  return settled;
}

/**
 * Charges one brand-manual extraction model call as its own ledger entry.
 * The PaddleOCR step is not billed: no authoritative public list price.
 */
export async function chargeBrandManualExtraction(input: {
  userId: string;
  identity: Pick<AgentModelIdentity, "provider" | "model">;
  usage: AgentModelUsage | null;
  at?: Date;
  projectId?: string;
}): Promise<number> {
  if (isSelfHostMode() || !input.usage) return 0;
  const price = priceDeepSeekCall({
    provider: input.identity.provider,
    model: input.identity.model,
    at: input.at ?? new Date(),
    usage: input.usage,
  });
  const chargedMicroUsd = chargedMicroUsdFromSupplierNanoUsd(price.nanoUsd);
  if (!price.pricedModel) {
    Sentry.captureMessage(
      `Brand manual extraction billed an unpriced model at the highest rate: ${input.identity.model}`,
      {
        level: "error",
        fingerprint: ["agent-run-billing", "unknown-model", input.identity.model],
        tags: { billing_action: "brand_manual_extraction" },
      },
    );
  }
  if (chargedMicroUsd <= 0) return 0;
  await chargeUsageAllowingNegative({
    userId: input.userId,
    amountMicroUsd: chargedMicroUsd,
    type: "brand_manual_extraction",
    metadata: {
      ...(input.projectId ? { projectId: input.projectId } : {}),
      ...breakdownLine(price, input.identity.model, input.usage as UsageJson),
    },
  });
  return chargedMicroUsd;
}
