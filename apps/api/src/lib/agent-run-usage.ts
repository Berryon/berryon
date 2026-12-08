/**
 * Records billable Agent run usage outside the main model steps. Kept apart
 * from the settlement code, and loading the database lazily, so the Agent
 * tool handlers that record usage stay importable without a database.
 */

import { type AgentRunUsageSource, agentRunUsage } from "../db/schema";
import { Sentry } from "../sentry";
import type { AgentModelIdentity, AgentModelUsage } from "./agent-model/types";
import { appLogger } from "./logger";
import { isSelfHostMode } from "./self-host-mode";

const usageLogger = appLogger.child({ component: "agent-run-usage" });

export interface AgentRunUsageEntry {
  runId: string;
  source: AgentRunUsageSource;
  identity?: Pick<AgentModelIdentity, "provider" | "model">;
  usage?: AgentModelUsage | null;
  requests?: number;
}

/** Persists billable usage for a run. Never throws: a lost row must not fail the conversation. */
export async function recordAgentRunUsage(entry: AgentRunUsageEntry): Promise<void> {
  if (isSelfHostMode()) return;
  try {
    const { db } = await import("../db");
    await db.insert(agentRunUsage).values({
      runId: entry.runId,
      source: entry.source,
      provider: entry.identity?.provider ?? null,
      model: entry.identity?.model ?? null,
      usage: entry.usage ? { ...entry.usage, calledAt: new Date().toISOString() } : null,
      requests: entry.requests ?? 0,
    });
  } catch (error) {
    usageLogger.error(
      { err: error, runId: entry.runId, source: entry.source },
      "Could not record Agent run usage",
    );
    Sentry.captureException(error, {
      fingerprint: ["agent-run-billing", "record-usage"],
      tags: { billing_action: "agent_run_usage" },
      extra: { runId: entry.runId, source: entry.source },
    });
  }
}
