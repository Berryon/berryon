import {
  canonicalFlowValue,
  flowProposalKey,
  flowRegenerationBaselines,
  flowRunCaps,
  getFlowAgentNodeRevision,
  type NodeFlowDocument,
  type NodeFlowGroupExecutionPlan,
  requestFilmAudioActionSchema,
  requestFlowMediaActionSchema,
  requestFlowRunActionSchema,
} from "@repo/shared";
import { z } from "zod";

const CLAIM_LIFETIME_MS = 3_600_000;
const claimsSchema = z.record(z.string(), z.number());

const intentSchema = z.object({
  token: z.string(),
  action: z.discriminatedUnion("_type", [
    requestFlowRunActionSchema,
    requestFlowMediaActionSchema,
    requestFilmAudioActionSchema,
  ]),
  edited: requestFilmAudioActionSchema
    .pick({ voice: true, lines: true, music: true })
    .extend({ captions: z.boolean() })
    .optional(),
  total: z.number().int().nonnegative(),
  server: z.boolean(),
  snapshot: z.string(),
  expires: z.number().int(),
});
type Intent = z.infer<typeof intentSchema>;

export function flowTopUpSnapshot(doc: NodeFlowDocument, plan: NodeFlowGroupExecutionPlan) {
  const ids = new Set(plan.steps.map((s) => s.nodeId));
  for (const id of ids) {
    for (const edge of doc.edges) if (edge.target === id) ids.add(edge.source);
  }
  return canonicalFlowValue({
    revision: doc.revision,
    caps: flowRunCaps(plan),
    revisions: doc.nodes
      .filter((n) => ids.has(n.id))
      .map((n) => [n.id, getFlowAgentNodeRevision(n)]),
    edges: doc.edges.filter((edge) => ids.has(edge.target)),
    runs: flowRegenerationBaselines(doc, [...ids]),
  });
}

export function flowTopUp(ownerId?: string, projectId?: string) {
  const key = ownerId && projectId && `flow-agent-top-up:${JSON.stringify([ownerId, projectId])}`;
  function read() {
    if (!key) return;
    try {
      const raw = window.sessionStorage.getItem(key);
      if (!raw) return;
      const result = intentSchema.safeParse(JSON.parse(raw));
      if (
        result.success &&
        result.data.expires > Date.now() &&
        result.data.action.projectId === projectId
      )
        return result.data;
      window.sessionStorage.removeItem(key);
    } catch {
      return;
    }
  }
  function clear(id: string) {
    const stored = read();
    if (!key || !stored || flowProposalKey(stored.action) !== id) return false;
    try {
      window.sessionStorage.removeItem(key);
      return true;
    } catch {
      return false;
    }
  }
  async function claim(id: string): Promise<boolean> {
    const stored = read();
    if (!key || !stored || !clear(id)) return false;
    const take = () => {
      try {
        const now = Date.now();
        const saved = claimsSchema.safeParse(
          JSON.parse(window.localStorage.getItem(`${key}:claims`) ?? "{}"),
        );
        const claims = Object.entries(saved.success ? saved.data : {}).filter(
          ([, at]) => now - at < CLAIM_LIFETIME_MS,
        );
        if (claims.some(([token]) => token === stored.token)) return false;
        claims.push([stored.token, now]);
        window.localStorage.setItem(`${key}:claims`, JSON.stringify(Object.fromEntries(claims)));
        return true;
      } catch {
        return false;
      }
    };
    const { locks } = window.navigator;
    return locks?.request ? locks.request(`${key}:claims`, take) : take();
  }
  function remember(intent: Omit<Intent, "expires" | "token">) {
    if (!key || intent.action.projectId !== projectId) return;
    try {
      window.sessionStorage.setItem(
        key,
        JSON.stringify({
          ...intent,
          token: crypto.randomUUID(),
          expires: Date.now() + CLAIM_LIFETIME_MS,
        }),
      );
    } catch {
      return;
    }
  }
  return { read, clear, claim, remember };
}
