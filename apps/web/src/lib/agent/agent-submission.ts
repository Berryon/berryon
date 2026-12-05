import type { AgentComposerSegment } from "@repo/shared";

// Reconcile an uncertain turn before preference-only edits can start another run.
export function createAgentSubmissionFingerprint(input: {
  content: AgentComposerSegment[];
  selectedSkillId?: string | null;
}) {
  return JSON.stringify({
    content: input.content.map((segment) =>
      segment.type === "references"
        ? { type: "references", urls: segment.items.map((item) => item.url) }
        : segment,
    ),
    selectedSkillId: input.selectedSkillId ?? null,
  });
}

// Keep an uncertain submission's identity across draft restoration and page reloads.
const pending = new Map<string, { id: string; fingerprint: string }>();
const storageKey = (projectId: string) => `berryon-agent-submission:${projectId}`;

export function getAgentSubmissionId(projectId: string, fingerprint: string): string {
  let saved = pending.get(projectId);
  try {
    const raw = localStorage.getItem(storageKey(projectId));
    if (raw) saved = JSON.parse(raw);
  } catch {
    /* In-memory retries still retain their identity when storage is unavailable. */
  }
  if (saved?.fingerprint === fingerprint && typeof saved.id === "string") return saved.id;
  const next = { id: crypto.randomUUID(), fingerprint };
  pending.set(projectId, next);
  try {
    localStorage.setItem(storageKey(projectId), JSON.stringify(next));
  } catch {
    /* See above. */
  }
  return next.id;
}

export function clearAgentSubmission(projectId: string) {
  pending.delete(projectId);
  try {
    localStorage.removeItem(storageKey(projectId));
  } catch {
    /* Optional browser storage. */
  }
}
