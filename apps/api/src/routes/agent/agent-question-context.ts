import type { AgentQuestionReceipt } from "@repo/shared";
import { requiresGenerationClearance } from "../../lib/generation-clearance-policy";
import {
  getGenerationClearanceExpiry,
  waitForGenerationClearance,
} from "../../lib/generation-clearance-service";
import { stageAgentQuestionContext, suspendAgentQuestion } from "./agent-question-persistence";
import type { AgentV2Model } from "./mastra-model";
import { getMastraQuestionStorage } from "./mastra-question-storage";
import type { RunMastraAgentRuntimeParams } from "./mastra-runtime-types";

/** Only persist data needed to reconstruct this execution, never a session token or live service. */
export type AgentQuestionRuntimeContext = Omit<
  RunMastraAgentRuntimeParams,
  "model" | "questions" | "aiService" | "stream" | "steering" | "ensureGenerationClearance"
> & {
  modelChoice: AgentV2Model;
  clearanceSessionId: string | null;
  canvasRevision?: number;
};

export function questionClearance(userId: string, sessionId: string | null, signal?: AbortSignal) {
  if (!sessionId) return undefined;
  return async (notify: () => Promise<void>, onHeartbeat?: () => Promise<void>) => {
    const owner = { userId, sessionId };
    const isExempt = async () =>
      !(await requiresGenerationClearance(userId, sessionId, "app")).required;
    if (await isExempt()) return true;
    if (await getGenerationClearanceExpiry(owner)) return true;
    await notify();
    return waitForGenerationClearance({ ...owner, signal, isExempt, onHeartbeat });
  };
}

export function createAgentQuestionLifecycle(
  context: AgentQuestionRuntimeContext,
  publish: (receipt: AgentQuestionReceipt) => Promise<void>,
): NonNullable<RunMastraAgentRuntimeParams["questions"]> {
  const { runId, userId, projectId } = context;
  const scope = { runId, userId, projectId };
  return {
    storage: getMastraQuestionStorage(),
    beforeSuspend: (toolCallId, question, updatedContext, assistantSegments) =>
      stageAgentQuestionContext(
        scope,
        { ...context, ...updatedContext },
        toolCallId,
        assistantSegments,
        question,
      ),
    onSuspend: async ({ toolCallId, question, assistantSegments, updatedContext }) => {
      const receipt = await suspendAgentQuestion({
        ...scope,
        toolCallId,
        question,
        assistantSegments,
        context: { ...context, ...updatedContext },
      });
      if (!receipt.duplicate) await publish(receipt);
    },
  };
}
