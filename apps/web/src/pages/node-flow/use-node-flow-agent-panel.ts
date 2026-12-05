import type { NodeFlowDocument, NodeFlowNode } from "@repo/shared";
import { useCallback, useMemo, useRef, useState } from "react";
import { useFlowRailPanels } from "@/hooks/use-flow-history";
import { createFlowAgentApplier } from "@/lib/node-flow-agent-plan";

export interface UseNodeFlowAgentPanelOptions {
  nodes: readonly NodeFlowNode[];
  railDisabled: boolean;
  commit: (update: (document: NodeFlowDocument) => NodeFlowDocument) => boolean;
  translateMediaTitle: (nodeType: "text" | "image" | "video" | "audio") => string;
  onClearMenu: () => void;
  onSelectNode: (nodeId: string) => void;
  onCloseLibrary: () => void;
}

/**
 * Coordinates the Flow Agent drawer alongside the mutually exclusive search/history rail
 * panels so opening one automatically closes the other and the asset library.
 */
export function useNodeFlowAgentPanel({
  nodes,
  railDisabled,
  commit,
  translateMediaTitle,
  onClearMenu,
  onSelectNode,
  onCloseLibrary,
}: UseNodeFlowAgentPanelOptions) {
  const [open, setOpen] = useState(false);
  const translateRef = useRef(translateMediaTitle);
  translateRef.current = translateMediaTitle;
  const onClearMenuRef = useRef(onClearMenu);
  onClearMenuRef.current = onClearMenu;
  const onCloseLibraryRef = useRef(onCloseLibrary);
  onCloseLibraryRef.current = onCloseLibrary;

  const close = useCallback(() => setOpen(false), []);

  const rail = useFlowRailPanels(
    nodes,
    railDisabled,
    useCallback(() => {
      onClearMenuRef.current();
      setOpen(false);
    }, []),
    onSelectNode,
  );

  const toggle = useCallback(() => {
    setOpen((prev) => {
      const next = !prev;
      if (next) {
        rail.close();
        onCloseLibraryRef.current();
      }
      return next;
    });
  }, [rail]);

  const applyFlowOperations = useMemo(
    () => createFlowAgentApplier(commit, (type) => translateRef.current(type)),
    [commit],
  );

  return {
    open,
    close,
    toggle,
    rail,
    applyFlowOperations,
    workbenchProps: {
      onOpenFlowAgent: toggle,
      flowAgentOpen: open,
    },
    overlayProps: {
      rail,
      flowAgentOpen: open,
      onCloseFlowAgent: close,
      onApplyFlowOperations: applyFlowOperations,
    },
  };
}
