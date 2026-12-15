import type { NodeFlowDocument } from "@repo/shared";
import { useCallback, useEffect } from "react";
import { useTranslation } from "react-i18next";
import { toast } from "sonner";
import { api } from "@/lib/api";
import { downloadFilesAsZip } from "@/lib/download-utils";
import { isNodeFlowNodeLocked } from "@/lib/node-flow";
import { exportNodeFlowTimelineFilm } from "@/lib/node-flow-film-export";
import {
  createNodeFlowPlaylist,
  type NodeFlowPlaylistOriginalMedia,
} from "@/lib/node-flow-playlist";
import {
  insertPlaylistExportNode,
  persistExportedClipDuration,
  summarizeOriginalDownloads,
} from "@/lib/node-flow-playlist-host";
import type { NodeFlowTimelinePlan } from "@/lib/node-flow-timeline";
import { uploadNodeFlowVideoBlob } from "@/lib/node-flow-video-upload";
import { selectNodeFlowNodes } from "./node-flow-selection";
import type { useNodeFlowEditor } from "./use-node-flow-editor";

type NodeFlowEditor = ReturnType<typeof useNodeFlowEditor>;

/**
 * Legacy playlist node session: create from selected video nodes, open/close the editor, and
 * export the playlist through the shared film exporter. Which editor is open belongs to the
 * chrome panel state (the editor takes the left dock slot), so it arrives here controlled.
 */
export function useNodeFlowPlaylist(
  document: NodeFlowDocument,
  editor: NodeFlowEditor,
  panel: {
    openPlaylistId: string | null;
    onOpen: (playlistId: string) => void;
    onClose: () => void;
    onBeforeOpen?: () => void;
  },
) {
  const { t } = useTranslation("nodeFlow");
  const { openPlaylistId, onOpen, onClose: close, onBeforeOpen } = panel;
  const setOpenPlaylistId = useCallback(
    (playlistId: string | null) => (playlistId ? onOpen(playlistId) : close()),
    [close, onOpen],
  );

  useEffect(() => {
    if (!openPlaylistId) return;
    const playlist = document.nodes.find(
      (node) => node.id === openPlaylistId && node.type === "playlist",
    );
    if (!playlist || isNodeFlowNodeLocked(document, openPlaylistId)) setOpenPlaylistId(null);
  }, [document, openPlaylistId, setOpenPlaylistId]);

  const create = useCallback(
    (nodeIds: string[]) => {
      let playlistId: string | null = null;
      const accepted = editor.commit((current) => {
        const result = createNodeFlowPlaylist(current, nodeIds, { title: t("playlist.title") });
        playlistId = result.playlistId;
        return result.document;
      });
      if (!accepted || !playlistId) return null;
      editor.setMenu(null);
      selectNodeFlowNodes(editor, [playlistId]);
      onBeforeOpen?.();
      setOpenPlaylistId(playlistId);
      return playlistId;
    },
    [editor, onBeforeOpen, setOpenPlaylistId, t],
  );

  const open = useCallback(
    (playlistId: string) => {
      onBeforeOpen?.();
      setOpenPlaylistId(playlistId);
    },
    [onBeforeOpen, setOpenPlaylistId],
  );

  const exportFilm = useCallback(
    async (plan: NodeFlowTimelinePlan, mode: "download" | "canvas" = "download") => {
      const toastId = toast.loading(
        t(mode === "canvas" ? "playlist.exportingToCanvas" : "playlist.exporting"),
      );
      try {
        const result = await exportNodeFlowTimelineFilm(plan);
        if (mode === "canvas") {
          const asset = await uploadNodeFlowVideoBlob({
            blob: result.blob,
            filename: `playlist-${Math.round(plan.totalSeconds)}s.${
              result.mimeType === "video/webm" ? "webm" : "mp4"
            }`,
            width: result.width,
            height: result.height,
            durationSeconds: result.durationSeconds,
          });
          const playlist = document.nodes.find((node) => node.id === openPlaylistId);
          const inserted = await insertPlaylistExportNode(
            () =>
              editor.addNode(
                "video",
                playlist ? { x: playlist.position.x, y: playlist.position.y + 300 } : undefined,
                [],
                {
                  id: asset.assetId,
                  url: asset.url,
                  width: result.width,
                  height: result.height,
                  duration: result.durationSeconds,
                },
                asset.title,
              ),
            async () => {
              await api.api.assets.delete.$post({ json: { assetIds: [asset.assetId] } });
            },
          );
          if (!inserted) {
            toast.error(t("playlist.exportCanvasNodeFailed"), { id: toastId });
            return;
          }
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
          if (!persisted) {
            toast.error(t("playlist.exportCanvasNodeFailed"), { id: toastId });
            return;
          }
          toast.success(t("playlist.exportedToCanvas"), { id: toastId });
          return;
        }
        const url = URL.createObjectURL(result.blob);
        const anchor = document_.createElement("a");
        anchor.href = url;
        anchor.download = `berryon-playlist-${Math.round(plan.totalSeconds)}s.${
          result.mimeType === "video/webm" ? "webm" : "mp4"
        }`;
        anchor.rel = "noopener";
        anchor.style.display = "none";
        document_.body.appendChild(anchor);
        anchor.click();
        anchor.remove();
        setTimeout(() => URL.revokeObjectURL(url), 60_000);
        toast.success(t("playlist.exported", { seconds: Math.round(plan.totalSeconds) }), {
          id: toastId,
        });
      } catch {
        toast.error(
          t(mode === "canvas" ? "playlist.exportCanvasFailed" : "playlist.exportFailed"),
          { id: toastId },
        );
      }
    },
    [document, editor, openPlaylistId, t],
  );

  const downloadOriginals = useCallback(
    async (clips: NodeFlowPlaylistOriginalMedia[]) => {
      if (clips.length === 0) return;
      const toastId = toast.loading(t("playlist.downloadingOriginals"));
      try {
        const files = clips.map((clip, index) => {
          const safe = clip.title.replace(/[\\/:*?"<>|]/g, "_").slice(0, 80) || clip.nodeId;
          return { url: clip.url, fileName: `${String(index + 1).padStart(2, "0")}-${safe}.mp4` };
        });
        const result = await downloadFilesAsZip(files, "berryon-playlist-originals.zip");
        const status = summarizeOriginalDownloads(result, files.length);
        if (status === "success") {
          toast.success(t("playlist.downloadedOriginals", { count: files.length }), {
            id: toastId,
          });
        } else if (status === "partial") {
          toast.error(
            t("playlist.downloadOriginalsPartial", {
              count: files.length - result.failedCount,
              failed: result.failedCount,
            }),
            { id: toastId },
          );
        } else {
          toast.error(t("playlist.downloadOriginalsFailed"), { id: toastId });
        }
      } catch {
        toast.error(t("playlist.downloadOriginalsFailed"), { id: toastId });
      }
    },
    [t],
  );

  return {
    openPlaylistId,
    create,
    open,
    close,
    exportFilm,
    downloadOriginals,
    contextProps: { onCreatePlaylist: create, onOpenPlaylist: open },
    overlayProps: {
      openPlaylistId,
      onClosePlaylist: close,
      onExportPlaylist: exportFilm,
    },
  };
}

// Browser document under a different name so the hook parameter `document` stays the canvas doc.
const document_ = globalThis.document;
