import type { NodeFlowDocument } from "@repo/shared";
import { useCallback, useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import { isComposingKey } from "@/components/node-flow/ime-keyboard";
import { canConnectNodeFlow, isNodeFlowNodeLocked } from "@/lib/node-flow";
import { appendNodeFlowReferenceEdge } from "@/lib/node-flow-references";
import { selectNodeFlowNodes } from "./node-flow-selection";
import type { useNodeFlowEditor } from "./use-node-flow-editor";

export function useNodeFlowReferencePicking(
  document: NodeFlowDocument,
  disabled: boolean,
  editor: ReturnType<typeof useNodeFlowEditor>,
) {
  const { t } = useTranslation("nodeFlow");
  const [targetId, setTargetId] = useState<string | null>(null);
  const [hint, setHint] = useState<{
    title: string;
    point: { x: number; y: number };
  } | null>(null);
  const target = document.nodes.find((node) => node.id === targetId);
  const validTarget =
    !disabled &&
    (target?.type === "image" || target?.type === "video") &&
    !isNodeFlowNodeLocked(document, target.id);
  const activeTarget = validTarget ? targetId : null;

  const exit = useCallback(() => {
    setTargetId(null);
    setHint(null);
  }, []);

  useEffect(() => {
    if (targetId && !validTarget) exit();
  }, [targetId, validTarget, exit]);

  useEffect(() => {
    if (!activeTarget) return;
    const keydown = (event: KeyboardEvent) => {
      if (event.key !== "Escape" || event.defaultPrevented || isComposingKey(event)) return;
      if (event.target instanceof Element && event.target.closest('[role="dialog"], [role="menu"]'))
        return;
      event.preventDefault();
      event.stopPropagation();
      exit();
    };
    window.addEventListener("keydown", keydown, true);
    return () => window.removeEventListener("keydown", keydown, true);
  }, [activeTarget, exit]);

  const start = (nodeId: string) => {
    if (
      disabled ||
      !document.nodes.some(
        (node) => node.id === nodeId && (node.type === "image" || node.type === "video"),
      ) ||
      isNodeFlowNodeLocked(document, nodeId)
    )
      return;
    editor.setMenu(null);
    setHint(null);
    setTargetId(nodeId);
  };

  const pick = (sourceId: string) => {
    if (!activeTarget) return;
    const targetId = activeTarget;
    const accepted = editor.commit((current) =>
      canConnectNodeFlow(current, { source: sourceId, target: targetId })
        ? appendNodeFlowReferenceEdge(current, targetId, sourceId, crypto.randomUUID())
        : current,
    );
    if (!accepted) return;
    // Keep the picked-into node selected so its composer stays open for the next frame/parameter.
    // Edge selection is still cleared by the controlled single-node selection.
    selectNodeFlowNodes(editor, [targetId]);
    exit();
  };

  const hover = (sourceId: string, point: { x: number; y: number }) => {
    const source = document.nodes.find((node) => node.id === sourceId);
    if (
      !activeTarget ||
      !source ||
      !canConnectNodeFlow(document, { source: sourceId, target: activeTarget })
    ) {
      setHint(null);
      return;
    }
    setHint({
      title: source.title || t(`media.${source.type}`),
      point: { x: point.x, y: point.y - 8 },
    });
  };

  return { targetId: activeTarget, hint, start, exit, pick, hover, leave: () => setHint(null) };
}
