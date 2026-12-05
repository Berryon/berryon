import type { NodeFlowDocument } from "@repo/shared";
import { useTranslation } from "react-i18next";
import { toast } from "sonner";
import {
  type NodeFlowStackDragPoint,
  resolveNodeFlowStackDragIn,
  resolveNodeFlowStackDragOut,
} from "@/lib/node-flow-stack-drag";
import {
  addNodesToNodeFlowStack,
  createNodeFlowStack,
  removeNodeFlowStack,
  removeNodesFromNodeFlowStack,
  updateNodeFlowStack,
} from "@/lib/node-flow-stacks";
import type { useNodeFlowEditor } from "./use-node-flow-editor";

type NodeFlowEditor = ReturnType<typeof useNodeFlowEditor>;

export interface NodeFlowStackActionsArgs {
  editor: NodeFlowEditor;
  document: NodeFlowDocument;
}

/**
 * Stack provider callbacks (OR08/OR11): each mutation is one editor commit (one undo step and one
 * canvas save) and keeps the existing toast copy/count rules from the group actions.
 */
export function useNodeFlowStackActions({ editor, document }: NodeFlowStackActionsArgs) {
  const { t } = useTranslation("nodeFlow");
  const onStackSelection = (ids: string[]) => {
    if (ids.length < 2) return false;
    let count = 0;
    const accepted = editor.commit((current) => {
      const result = createNodeFlowStack(current, ids);
      if (!result) return current;
      count = result.stack.nodeIds.length;
      return result.document;
    });
    if (!accepted) {
      toast.error(t("stack.failed"));
      return false;
    }
    toast.success(t("stack.created", { count }));
    return true;
  };
  const commitStack = (mutate: (current: NodeFlowDocument) => NodeFlowDocument | null) => {
    let accepted = false;
    editor.commit((current) => {
      const next = mutate(current);
      if (!next) return current;
      accepted = true;
      return next;
    });
    if (!accepted) toast.error(t("stack.failed"));
    return accepted;
  };
  const onUnstack = (stackId: string) =>
    commitStack((current) => removeNodeFlowStack(current, stackId));
  const onToggleStackCollapsed = (stackId: string) => {
    const stack = document.stacks?.find((item) => item.id === stackId);
    if (!stack) return false;
    return commitStack((current) =>
      updateNodeFlowStack(current, stackId, { collapsed: stack.collapsed === false }),
    );
  };
  const onAddStackMembers = (stackId: string) => {
    const ids = editor.selectedIds;
    if (ids.length === 0) return false;
    return commitStack(
      (current) => addNodesToNodeFlowStack(current, stackId, ids)?.document ?? null,
    );
  };
  const onRemoveStackMembers = (stackId: string) => {
    const ids = editor.selectedIds;
    if (ids.length === 0) return false;
    return commitStack(
      (current) => removeNodesFromNodeFlowStack(current, stackId, ids)?.document ?? null,
    );
  };
  /** OR10: after a node drag, merge into a stack when dropped inside its bounds or remove members
   * dragged beyond a stack's padded bounds. Membership changes are one commit each (the drag move
   * itself is already committed by the editor). */
  const onStackNodeDragStop = (points: NodeFlowStackDragPoint[]) => {
    if (points.length === 0) return false;
    const dragIn = resolveNodeFlowStackDragIn(document, points);
    if (dragIn) {
      const accepted = editor.commit((current) => {
        const result = addNodesToNodeFlowStack(current, dragIn.stackId, dragIn.nodeIds);
        return result?.document ?? current;
      });
      if (accepted) toast.success(t("stack.updated"));
      return accepted;
    }
    const dragOuts = resolveNodeFlowStackDragOut(document, points);
    if (dragOuts.length === 0) return false;
    let accepted = false;
    editor.commit((current) => {
      let next = current;
      for (const target of dragOuts) {
        const result = removeNodesFromNodeFlowStack(next, target.stackId, target.nodeIds);
        if (result) next = result.document;
      }
      accepted = next !== current;
      return next;
    });
    if (accepted) toast.success(t("stack.updated"));
    return accepted;
  };
  return {
    onStackSelection,
    onUnstack,
    onToggleStackCollapsed,
    onAddStackMembers,
    onRemoveStackMembers,
    onStackNodeDragStop,
  };
}
