/**
 * Agent request-snapshot log store.
 *
 * Request snapshots are pure diagnostic blobs (system prompt, history, tool
 * schemas) that can reach tens of KB per run. They are written to R2 object
 * storage instead of PostgreSQL: the DB row keeps only a small reference
 * { r2Key, size } so hot storage stays small and the diagnostic payload is
 * fetched on demand when an Admin opens Raw Data.
 */

import { deleteFromR2, readR2Object, uploadAgentLogJson } from "../../lib/r2";

const AGENT_LOG_PREFIX = "agent-logs";

export type AgentRequestSnapshotRef = {
  r2Key: string;
  size: number;
};

function logEnv(): string {
  return process.env.NODE_ENV === "production" ? "prod" : "dev";
}

export function agentRequestSnapshotKey(projectId: string, runId: string): string {
  return `${AGENT_LOG_PREFIX}/${logEnv()}/${projectId}/${runId}.json`;
}

export function isAgentRequestSnapshotRef(value: unknown): value is AgentRequestSnapshotRef {
  if (!value || typeof value !== "object" || Array.isArray(value)) return false;
  const candidate = value as Record<string, unknown>;
  return (
    typeof candidate.r2Key === "string" &&
    candidate.r2Key.startsWith(`${AGENT_LOG_PREFIX}/`) &&
    typeof candidate.size === "number"
  );
}

export async function storeAgentRequestSnapshot(input: {
  projectId: string;
  runId: string;
  snapshot: Record<string, unknown>;
}): Promise<AgentRequestSnapshotRef> {
  const key = agentRequestSnapshotKey(input.projectId, input.runId);
  const { key: storedKey, size } = await uploadAgentLogJson({
    key,
    value: input.snapshot,
  });
  return { r2Key: storedKey, size };
}

export async function loadAgentRequestSnapshot(
  ref: AgentRequestSnapshotRef,
): Promise<Record<string, unknown> | null> {
  const raw = await readR2Object(ref.r2Key);
  if (!raw) return null;
  try {
    const parsed = JSON.parse(raw) as unknown;
    return parsed && typeof parsed === "object" && !Array.isArray(parsed)
      ? (parsed as Record<string, unknown>)
      : null;
  } catch {
    return null;
  }
}

export async function deleteAgentRequestSnapshot(ref: AgentRequestSnapshotRef): Promise<void> {
  await deleteFromR2(ref.r2Key);
}
