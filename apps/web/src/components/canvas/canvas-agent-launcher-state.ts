import type { ChatMessage } from "@/stores/agent-store-types";

const PENDING_STATUSES = new Set(["awaiting_submission", "queued", "running"]);
const FINISHED_STATUSES = new Set(["succeeded", "failed", "cancelled"]);

export interface AgentLauncherRound {
  messageId: string | null;
  /** Generation tasks in the round that have not finished yet. */
  pending: number;
  /** Generation tasks in the round that have finished, successfully or not. */
  finished: number;
  total: number;
  /** Name of the first task still generating, when the Agent gave it one. */
  activeName?: string;
  /** Task ids that produced canvas results, for locating them on the canvas. */
  resultTaskIds: string[];
  resultCount: number;
  onlyImages: boolean;
}

/**
 * Summarizes the Agent's latest reply for the collapsed launcher. A reply can finish while its
 * images are still generating, so pending tasks keep the launcher in its working state.
 */
export function summarizeLatestRound(history: readonly ChatMessage[]): AgentLauncherRound {
  let message: ChatMessage | undefined;
  for (let index = history.length - 1; index >= 0 && !message; index--) {
    if (history[index].role === "assistant") message = history[index];
  }
  const round: AgentLauncherRound = {
    messageId: message?.id ?? null,
    pending: 0,
    finished: 0,
    total: 0,
    resultTaskIds: [],
    resultCount: 0,
    onlyImages: true,
  };
  for (const segment of message?.segments ?? []) {
    if (segment.type !== "generation_task") continue;
    round.total++;
    if (PENDING_STATUSES.has(segment.status)) {
      round.pending++;
      round.activeName ??= segment.name?.trim() || undefined;
    }
    if (FINISHED_STATUSES.has(segment.status)) round.finished++;
    if (segment.status !== "succeeded") continue;
    const results = segment.results?.length ?? 0;
    if (results === 0) continue;
    round.resultTaskIds.push(segment.taskId);
    round.resultCount += results;
    if (segment.mediaType !== "image") round.onlyImages = false;
  }
  return round;
}

export type AgentLauncherCopy =
  | { key: "launcher.placeholder" }
  | { key: "launcher.thinking" }
  | { key: "launcher.generating"; name?: string; finished: number; total: number }
  | { key: "launcher.doneImages" | "launcher.doneResults"; count: number }
  | { key: "launcher.replied" };

export function launcherCopy(
  round: AgentLauncherRound,
  state: "idle" | "working" | "done",
): AgentLauncherCopy {
  if (state === "idle") return { key: "launcher.placeholder" };
  if (state === "working") {
    if (round.pending === 0) return { key: "launcher.thinking" };
    return {
      key: "launcher.generating",
      name: round.activeName,
      finished: round.finished,
      total: round.total,
    };
  }
  if (round.resultCount === 0) return { key: "launcher.replied" };
  return {
    key: round.onlyImages ? "launcher.doneImages" : "launcher.doneResults",
    count: round.resultCount,
  };
}
