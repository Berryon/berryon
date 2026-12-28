import type { NodeFlowDocument, NodeFlowMedia, NodeFlowNode } from "@repo/shared";
import { isNodeFlowNodeLocked } from "@/lib/node-flow";
import { applyNodeFlowImageLoad } from "@/lib/node-flow-image-display";
import { prepareNodeFlowResultApplication } from "@/lib/node-flow-result-apply";
import {
  type NodeFlowResultPreviewSnapshot,
  previewNodeFlowResult,
  restoreNodeFlowResultPreview,
} from "@/lib/node-flow-result-preview";
import { getNodeFlowResultBatches, selectNodeFlowResult } from "@/lib/node-flow-results";

type Commit = (update: (document: NodeFlowDocument) => NodeFlowDocument, group?: string) => boolean;

export type NodeFlowResultActions = ReturnType<typeof createNodeFlowResultActions>;

export function createNodeFlowResultActions(
  commit: Commit,
  title: (type: NodeFlowNode["type"]) => string,
) {
  return {
    loadImage(
      nodeId: string,
      media: Pick<NodeFlowMedia, "id" | "url">,
      dimensions: { width: number; height: number },
    ) {
      return commit(
        (document) => applyNodeFlowImageLoad(document, nodeId, media, dimensions),
        "image-load",
      );
    },
    selectResult(nodeId: string, runId: string, mediaId: string) {
      let unchanged = false;
      const accepted = commit((document) => {
        const next = selectNodeFlowResult(document, nodeId, runId, mediaId);
        const node = document.nodes.find((item) => item.id === nodeId);
        unchanged =
          next === document &&
          !isNodeFlowNodeLocked(document, nodeId) &&
          node?.origin?.runId === runId &&
          node.origin.mediaId === mediaId;
        return next;
      });
      return accepted || unchanged;
    },
    applyResult(nodeId: string, runId: string, mediaId: string) {
      let application: ReturnType<typeof prepareNodeFlowResultApplication> = null;
      const accepted = commit((document) => {
        const node = document.nodes.find((item) => item.id === nodeId);
        if (!node) return document;
        application = prepareNodeFlowResultApplication(
          document,
          nodeId,
          runId,
          mediaId,
          title(node.type),
        );
        return application?.empty ?? document;
      });
      if (accepted && application) {
        const populated = (
          application as NonNullable<ReturnType<typeof prepareNodeFlowResultApplication>>
        ).populated;
        return commit(() => populated);
      }
      return false;
    },
    previewResult(
      nodeId: string,
      runId: string,
      mediaId: string,
      dimensions?: { width: number; height: number },
    ) {
      let valid = false;
      const accepted = commit((document) => {
        valid =
          !isNodeFlowNodeLocked(document, nodeId) &&
          getNodeFlowResultBatches(document, nodeId).some(
            (batch) => batch.runId === runId && batch.media.some((media) => media.id === mediaId),
          );
        return previewNodeFlowResult(document, nodeId, runId, mediaId, dimensions);
      });
      return accepted || valid;
    },
    restoreResultPreview(nodeId: string, snapshot: NodeFlowResultPreviewSnapshot) {
      return commit((document) => restoreNodeFlowResultPreview(document, nodeId, snapshot));
    },
  };
}
