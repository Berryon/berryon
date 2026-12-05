import { useCallback, useState, useSyncExternalStore } from "react";
import { useTranslation } from "react-i18next";
import { toast } from "sonner";
import { fetchAsBlob, triggerBlobDownload } from "@/lib/download-utils";
import {
  createNodeFlowZip,
  downloadNodeFlowTargets,
  getNodeFlowDownloadTargets,
} from "@/lib/node-flow-download";
import {
  isNodeFlowDownloadBusy,
  runNodeFlowDownload,
  subscribeNodeFlowDownload,
} from "@/lib/node-flow-download-controller";
import {
  clampNodeFlowDownloadProgress,
  getNodeFlowDownloadOutcome,
} from "@/lib/node-flow-download-feedback";
import type { NodeFlowDownloadProgress } from "@/lib/node-flow-download-types";
import { useNodeFlowUI } from "./context";

export interface NodeFlowDownloadController {
  downloading: boolean;
  progress: NodeFlowDownloadProgress | null;
  download: (ids: readonly string[]) => Promise<void>;
}

/**
 * Shared read-only batch download controller (OR14).
 *
 * Extracted from the selection toolbar so group frames can reuse the same flow: the frozen download
 * core filters targets, chooses direct-save vs ZIP and reports progress, while this hook clamps
 * progress and shows exactly one outcome toast (success/partial/failure). Downloads never mutate
 * the canvas document.
 */
export function useNodeFlowDownload(): NodeFlowDownloadController {
  const { t } = useTranslation("nodeFlow");
  const ui = useNodeFlowUI();
  const downloading = useSyncExternalStore(
    subscribeNodeFlowDownload,
    isNodeFlowDownloadBusy,
    isNodeFlowDownloadBusy,
  );
  const [progress, setProgress] = useState<NodeFlowDownloadProgress | null>(null);

  const download = useCallback(
    async (ids: readonly string[]) => {
      const targets = getNodeFlowDownloadTargets(ui.document, ids);
      if (targets.length === 0) return;
      // Shared gate: the toolbar, group header and stack gallery all disable together while one
      // batch is transferring, so parallel batches cannot race the same ZIP filename/toast.
      const started = await runNodeFlowDownload(async () => {
        setProgress(null);
        try {
          const result = await downloadNodeFlowTargets(
            targets,
            {
              fetchBlob: fetchAsBlob,
              saveBlob: triggerBlobDownload,
              createZip: createNodeFlowZip,
            },
            {
              onProgress: (next) =>
                setProgress(clampNodeFlowDownloadProgress(next.completed, next.total)),
            },
          );
          // One result toast only: the outcome helper folds downloaded/failed into
          // success/partial/failed.
          const outcome = getNodeFlowDownloadOutcome(result.downloaded, result.failed);
          if (outcome.kind === "failed") {
            toast.error(t("selection.downloadFailed", { count: outcome.failed }));
          } else if (outcome.kind === "partial") {
            toast.error(
              t("selection.downloadPartial", {
                downloaded: outcome.downloaded,
                failed: outcome.failed,
              }),
            );
          } else {
            toast.success(t("selection.downloaded", { count: outcome.downloaded }));
          }
        } catch {
          toast.error(t("selection.downloadFailed", { count: targets.length }));
        } finally {
          setProgress(null);
        }
      });
      // Another entry point already runs a batch: its buttons are disabled; do nothing here.
      if (!started) return;
    },
    [t, ui.document],
  );

  return { downloading, progress, download };
}
