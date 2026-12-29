import type { NodeFlowDocument, NodeFlowNode } from "@repo/shared";
import { useCallback, useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import { toast } from "sonner";
import { api } from "@/lib/api";
import { getNodeFlowNodeSize } from "@/lib/node-flow";
import { exportNodeFlowTimelineFilm } from "@/lib/node-flow-film-export";
import { findFreeNodeFlowPosition, NODE_FLOW_GAP } from "@/lib/node-flow-placement";
import {
  insertPlaylistExportNode,
  persistExportedClipDuration,
} from "@/lib/node-flow-playlist-host";
import { buildNodeFlowVideoClipPlan } from "@/lib/node-flow-video-clip";
import { uploadNodeFlowVideoBlob } from "@/lib/node-flow-video-upload";
import type { useNodeFlowEditor } from "./use-node-flow-editor";

type NodeFlowEditor = ReturnType<typeof useNodeFlowEditor>;

export interface NodeFlowVideoSegmentInput {
  trimStart: number;
  trimEnd: number;
}

/**
 * Video trim / smart-cut host state: opens the D05 dialog for a video node and turns each confirmed
 * segment into a real, uploaded video node via the existing client film exporter.
 */
export function useNodeFlowVideoTrim(document: NodeFlowDocument, editor: NodeFlowEditor) {
  const { t } = useTranslation("nodeFlow");
  const [trimNodeId, setTrimNodeId] = useState<string | null>(null);

  const trimNode = trimNodeId
    ? (document.nodes.find((node) => node.id === trimNodeId && node.type === "video") ?? null)
    : null;

  useEffect(() => {
    if (trimNodeId && !trimNode) setTrimNodeId(null);
  }, [trimNode, trimNodeId]);

  const open = useCallback((nodeId: string) => setTrimNodeId(nodeId), []);
  const close = useCallback(() => setTrimNodeId(null), []);

  const createSegments = useCallback(
    async (node: NodeFlowNode, segments: NodeFlowVideoSegmentInput[], mode: "trim" | "smart") => {
      if (segments.length === 0) return;
      const toastId = toast.loading(t("videoTrim.creating", { count: segments.length }));
      const size = getNodeFlowNodeSize(node);
      const occupied = [...document.nodes];
      const created: string[] = [];
      let failed = 0;
      for (const [index, segment] of segments.entries()) {
        const plan = buildNodeFlowVideoClipPlan(
          document,
          node.id,
          segment.trimStart,
          segment.trimEnd,
          mode === "smart" ? `${node.title} · ${index + 1}` : `${node.title} · 剪辑`,
        );
        if (!plan) {
          failed += 1;
          continue;
        }
        try {
          const result = await exportNodeFlowTimelineFilm(plan);
          const asset = await uploadNodeFlowVideoBlob({
            blob: result.blob,
            filename: `${node.title || node.id}-${index + 1}.${
              result.mimeType === "video/webm" ? "webm" : "mp4"
            }`,
            width: result.width,
            height: result.height,
            durationSeconds: result.durationSeconds,
          });
          const position = findFreeNodeFlowPosition(occupied, {
            ...size,
            x: node.position.x + (1 + (index % 3)) * (size.width + NODE_FLOW_GAP.x),
            y: node.position.y + Math.floor(index / 3) * (size.height + NODE_FLOW_GAP.y),
          });
          const inserted = await insertPlaylistExportNode(
            () =>
              editor.addNode(
                "video",
                position,
                [],
                {
                  id: asset.assetId,
                  url: asset.url,
                  width: result.width,
                  height: result.height,
                  duration: result.durationSeconds,
                },
                mode === "smart" ? `${node.title} · ${index + 1}` : `${node.title} · 剪辑`,
              ),
            async () => {
              await api.api.assets.delete.$post({ json: { assetIds: [asset.assetId] } });
            },
          );
          if (!inserted) {
            failed += 1;
            continue;
          }
          occupied.push(inserted);
          const persisted = await persistExportedClipDuration({
            update: () =>
              editor.updateNode(inserted.id, {
                draft: {
                  ...inserted.draft,
                  video: {
                    model: "seedance-2.0",
                    mode: "reference",
                    duration: Math.max(1, Math.round(result.durationSeconds)),
                    aspectRatio: "16:9",
                  },
                },
              }),
            removeNode: () => editor.remove([inserted.id]),
            removeAsset: async () => {
              await api.api.assets.delete.$post({ json: { assetIds: [asset.assetId] } });
            },
          });
          if (persisted) created.push(inserted.id);
          else failed += 1;
        } catch {
          failed += 1;
        }
      }
      if (created.length > 0) {
        toast.success(
          t(failed > 0 ? "videoTrim.createPartial" : "videoTrim.created", {
            count: created.length,
            failed,
          }),
          { id: toastId },
        );
        if (created.length === segments.length) close();
      } else {
        toast.error(t("videoTrim.createFailed"), { id: toastId });
      }
    },
    [close, document, editor, t],
  );

  return {
    trimNode,
    open,
    close,
    createSegments,
    contextProps: { onTrimVideo: open },
    overlayProps: {
      trimVideoNodeId: trimNode?.id ?? null,
      onCloseTrimVideo: close,
      onCreateVideoSegments: createSegments,
    },
  };
}
