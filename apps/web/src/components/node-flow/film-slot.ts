import type { NodeFlowDocument } from "@repo/shared";
import type { ComponentType } from "react";
import type { NodeFlowEditor } from "@/pages/node-flow/use-node-flow-editor";

export interface NodeFlowFilmEditorSlotProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  document: NodeFlowDocument;
  editor: NodeFlowEditor;
  ownerId: string | null;
  locked: boolean;
  projectId?: string;
  name?: string;
}

export const NodeFlowFilmEditorSlot = null as ComponentType<NodeFlowFilmEditorSlotProps> | null;

export function hasFinishedNodeFlowVideo(document: NodeFlowDocument) {
  return document.nodes.some((node) => node.type === "video" && !!node.media?.url);
}
