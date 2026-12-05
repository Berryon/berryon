import type { NodeFlowDocument } from "@repo/shared";
import { useTranslation } from "react-i18next";
import { toast } from "sonner";
import {
  addNodesToNodeFlowGroup,
  removeNodesFromNodeFlowGroup,
} from "@/lib/node-flow-group-membership";
import { resizeNodeFlowGroupMembers } from "@/lib/node-flow-group-resize";
import { selectNodeFlowNodes } from "./node-flow-selection";
import type { useNodeFlowEditor } from "./use-node-flow-editor";

type NodeFlowEditor = ReturnType<typeof useNodeFlowEditor>;

/** Seed handed to the templates dialog when a group is saved as a template (OR07). */
export interface NodeFlowGroupTemplateSeed {
  name: string;
  nodeIds: string[];
  nonce: number;
}

export interface NodeFlowGroupActionsArgs {
  editor: NodeFlowEditor;
  document: NodeFlowDocument;
  openTemplateDialog: (seed: NodeFlowGroupTemplateSeed) => void;
}

/**
 * Group provider callbacks for the /flows UI context (OR03/OR04/OR07 subset).
 *
 * Extracted verbatim from index.tsx so the page keeps its line budget; the editor commit counts,
 * toast copy and counts, boolean results and silent no-op cases are unchanged.
 */
export function useNodeFlowGroupActions({
  editor,
  document,
  openTemplateDialog,
}: NodeFlowGroupActionsArgs) {
  const { t } = useTranslation("nodeFlow");

  const onGroupSelection = (ids: string[]) => {
    if (ids.length < 2) return false;
    if (editor.groupSelection(ids)) {
      toast.success(t("selection.grouped", { count: ids.length }));
      return true;
    }
    toast.error(t("selection.groupFailed"));
    return false;
  };

  const onUngroupGroup = (groupId: string) => {
    // Group frames own the undo affordance; the editor commit already records one step.
    if (editor.ungroupGroup(groupId)) {
      toast.success(t("selection.ungrouped"));
      return true;
    }
    toast.error(t("selection.groupFailed"));
    return false;
  };

  const onMoveGroupMembers = (groupId: string, dx: number, dy: number) =>
    editor.moveGroupMembers(groupId, dx, dy);

  const onRenameGroup = editor.renameGroup;
  const onRecolorGroup = editor.recolorGroup;

  const onSaveGroupTemplate = (groupId: string) => {
    const group = document.groups?.find((item) => item.id === groupId);
    if (!group) return;
    // Select the members through the controlled selection path so rings/toolbars and edge
    // clearing stay in sync, then seed the dialog.
    selectNodeFlowNodes(editor, group.nodeIds);
    openTemplateDialog({
      name: group.title,
      nodeIds: [...group.nodeIds],
      nonce: Date.now(),
    });
  };

  const onAddGroupMembers = (groupId: string) => {
    const ids = editor.selectedIds;
    if (ids.length === 0) return false;
    let added = 0;
    const accepted = editor.commit((current) => {
      const result = addNodesToNodeFlowGroup(current, groupId, ids);
      if (!result) return current;
      added = result.added.length;
      return result.document;
    });
    if (!accepted) {
      toast.error(t("selection.groupFailed"));
      return false;
    }
    toast.success(t("selection.groupMembersAdded", { count: added }));
    return true;
  };

  const onRemoveGroupMembers = (groupId: string) => {
    const ids = editor.selectedIds;
    if (ids.length === 0) return false;
    let removed = 0;
    const accepted = editor.commit((current) => {
      const result = removeNodesFromNodeFlowGroup(current, groupId, ids);
      if (!result) return current;
      removed = result.removed.length;
      return result.document;
    });
    if (!accepted) {
      toast.error(t("selection.groupFailed"));
      return false;
    }
    toast.success(t("selection.groupMembersRemoved", { count: removed }));
    return true;
  };

  const onResizeGroup = (groupId: string, scaleX: number, scaleY: number) => {
    const accepted = editor.commit((document) => {
      const result = resizeNodeFlowGroupMembers(document, groupId, scaleX, scaleY);
      return result?.document ?? document;
    });
    if (!accepted) toast.error(t("selection.groupFailed"));
    return accepted;
  };

  return {
    onGroupSelection,
    onUngroupGroup,
    onMoveGroupMembers,
    onRenameGroup,
    onRecolorGroup,
    onSaveGroupTemplate,
    onAddGroupMembers,
    onRemoveGroupMembers,
    onResizeGroup,
  };
}
