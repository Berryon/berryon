import type { AgentModelIdentity, AgentModelSessionRequest } from "../../lib/agent-model/types";
import { persistAgentTurnEvents, persistCanvasDispatch } from "./agent-runtime-persistence";
import { type IterationSnapshot, type ToolRecord, buildTurnResult } from "./mastra-runtime-result";
import type { ToolUseAction } from "./tool-result";

export function createCanvasDispatchPersistence(
  input: {
    runId: string;
    projectId: string;
    userId: string;
    identity: AgentModelIdentity;
    request: AgentModelSessionRequest;
  },
  state: { iterations: IterationSnapshot[]; toolRecords: ToolRecord[] },
) {
  const toolCallIds = new Set<string>();
  let persistedTurnCount = 0;

  return {
    toolCallIds,
    hasPersistedEvents: (turnIndex: number) => turnIndex < persistedTurnCount,
    beforeDispatch: async (tool: ToolUseAction) => {
      while (persistedTurnCount < state.iterations.length) {
        const turnResult = await buildTurnResult({
          identity: input.identity,
          request: input.request,
          iteration: state.iterations[persistedTurnCount],
          step: undefined,
          toolRecords: state.toolRecords,
          firstChunkMs: null,
        });
        await persistAgentTurnEvents({
          runId: input.runId,
          projectId: input.projectId,
          userId: input.userId,
          turnResult,
          skipEventToolCallIds: toolCallIds,
        });
        persistedTurnCount++;
      }
      await persistCanvasDispatch({ ...input, tool });
      toolCallIds.add(tool.toolUseId);
    },
  };
}
