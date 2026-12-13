import type { NodeFlowNode } from "@repo/shared";

export const NODE_FLOW_UPLOAD_ACCEPT = "image/*,video/*,audio/*";

export function nodeFlowUploadAccept(target?: Pick<NodeFlowNode, "type"> | null) {
  return target ? `${target.type}/*` : NODE_FLOW_UPLOAD_ACCEPT;
}

export function nodeFlowUploadType(type: string, target?: NodeFlowNode) {
  if (type !== "image" && type !== "video" && type !== "audio") return null;
  return target && target.type !== type ? null : type;
}

interface UploadBatch {
  ownerId: string;
  projectId: string;
  target: Pick<NodeFlowNode, "id" | "type" | "media" | "resultPreview"> | null;
  position: { x: number; y: number } | null;
  cancelled: boolean;
}

/** Uploads may finish in the library after their original canvas context disappears. */
export function createNodeFlowUploadBatch() {
  let current: UploadBatch | null = null;
  return {
    start(input: Omit<UploadBatch, "cancelled">) {
      if (current) return null;
      current = { ...input, target: structuredClone(input.target), cancelled: false };
      return current;
    },
    sync(ownerId: string | null, projectId: string) {
      if (current && (current.ownerId !== ownerId || current.projectId !== projectId))
        current.cancelled = true;
    },
    current() {
      return current;
    },
    canApply(locked: boolean, target?: NodeFlowNode) {
      if (!current || current.cancelled || locked) return false;
      if (!current.target) return true;
      return (
        target?.id === current.target.id &&
        target.type === current.target.type &&
        target.media?.id === current.target.media?.id &&
        target.media?.url === current.target.media?.url &&
        JSON.stringify(target.resultPreview) === JSON.stringify(current.target.resultPreview)
      );
    },
    finish(batch: UploadBatch) {
      if (current === batch) current = null;
    },
    cancel() {
      if (current) current.cancelled = true;
    },
  };
}
