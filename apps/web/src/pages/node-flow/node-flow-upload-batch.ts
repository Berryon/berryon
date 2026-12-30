import type { NodeFlowNode } from "@repo/shared";

export const NODE_FLOW_UPLOAD_ACCEPT = "image/*,video/*,audio/*";

export function nodeFlowUploadAccept(target?: Pick<NodeFlowNode, "type"> | null) {
  return target ? `${target.type}/*` : NODE_FLOW_UPLOAD_ACCEPT;
}

export function nodeFlowUploadType(type: string, target?: NodeFlowNode) {
  if (type !== "image" && type !== "video" && type !== "audio") return null;
  return target && target.type !== type ? null : type;
}

export async function waitWhile(blocked: () => boolean, timeoutMs = 10_000, stepMs = 50) {
  const deadline = Date.now() + timeoutMs;
  while (blocked() && Date.now() < deadline)
    await new Promise((resolve) => setTimeout(resolve, stepMs));
  return !blocked();
}

interface UploadBatch {
  ownerId: string;
  projectId: string;
  target: Pick<NodeFlowNode, "id" | "type" | "media" | "resultPreview"> | null;
  position: { x: number; y: number } | null;
}

/** Uploads may finish in the library after their original canvas context disappears. */
export function createNodeFlowUploads() {
  let batches: (UploadBatch & { files: Set<File> })[] = [];
  const replacing = (nodeId: string) => batches.some(({ target }) => target?.id === nodeId);
  const find = (file: File) => batches.find(({ files }) => files.has(file));
  return {
    start(input: UploadBatch, files: readonly File[]) {
      if (input.target && replacing(input.target.id)) return null;
      const batch = { ...input, target: structuredClone(input.target), files: new Set(files) };
      batches.push(batch);
      return batch;
    },
    sync(ownerId: string | null, projectId: string) {
      batches = batches.filter(
        (batch) => batch.ownerId === ownerId && batch.projectId === projectId,
      );
    },
    find,
    replacing,
    canApply(file: File, locked: boolean, target?: NodeFlowNode) {
      const batch = find(file);
      if (!batch || locked) return false;
      if (!batch.target) return true;
      return (
        target?.id === batch.target.id &&
        target.type === batch.target.type &&
        target.media?.id === batch.target.media?.id &&
        target.media?.url === batch.target.media?.url &&
        JSON.stringify(target.resultPreview) === JSON.stringify(batch.target.resultPreview)
      );
    },
    settle(file: File) {
      find(file)?.files.delete(file);
      batches = batches.filter(({ files }) => files.size > 0);
    },
    cancel() {
      batches = [];
    },
  };
}
