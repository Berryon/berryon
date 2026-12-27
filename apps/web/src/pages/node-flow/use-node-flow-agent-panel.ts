import type { NodeFlowDocument } from "@repo/shared";
import { useMemo, useRef } from "react";
import { createFlowAgentApplier } from "@/lib/node-flow-agent-plan";

export interface UseNodeFlowAgentPanelOptions {
  commit: (update: (document: NodeFlowDocument) => NodeFlowDocument) => boolean;
  translateMediaTitle: (nodeType: "text" | "image" | "video" | "audio") => string;
}

/** Applies generated node batches, such as storyboard shots from the text panel. */
export function useNodeFlowAgentPanel({
  commit,
  translateMediaTitle,
}: UseNodeFlowAgentPanelOptions) {
  const translateRef = useRef(translateMediaTitle);
  translateRef.current = translateMediaTitle;
  const applyFlowOperations = useMemo(
    () => createFlowAgentApplier(commit, (type) => translateRef.current(type)),
    [commit],
  );
  return { applyFlowOperations };
}
