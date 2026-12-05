import { useSyncExternalStore } from "react";
import {
  NODE_FLOW_DEFAULT_BATCH_RESULT_MODE,
  type NodeFlowBatchResultMode,
  readNodeFlowBatchResultMode,
  subscribeNodeFlowBatchResultMode,
  writeNodeFlowBatchResultMode,
} from "@/lib/node-flow-batch-result-preferences";

/** Current OR12 batch result organization mode, synced across every mounted composer. */
export function useNodeFlowBatchResultMode(): NodeFlowBatchResultMode {
  return useSyncExternalStore(
    subscribeNodeFlowBatchResultMode,
    readNodeFlowBatchResultMode,
    () => NODE_FLOW_DEFAULT_BATCH_RESULT_MODE,
  );
}

export function changeNodeFlowBatchResultMode(mode: NodeFlowBatchResultMode): void {
  writeNodeFlowBatchResultMode(mode);
}
