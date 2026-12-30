import { NODE_FLOW_MAX_DRAFT_SECONDS, type NodeFlowVideoDraft } from "@repo/shared";

/** Text helpers for the playlist host actions (export-to-canvas insertion, originals zip status). */
export type PlaylistOriginalDownloadStatus = "success" | "partial" | "failed";

/** The zip util can write a partial archive; only a full success may be reported as success. */
export function summarizeOriginalDownloads(
  result: { success: boolean; failedCount: number },
  total: number,
): PlaylistOriginalDownloadStatus {
  if (!result.success || (total > 0 && result.failedCount >= total)) return "failed";
  return result.failedCount > 0 ? "partial" : "success";
}

/**
 * Insert the exported playlist video node. When the canvas rejects the insert (busy/conflict/node
 * limit) the uploaded asset is removed again so storage cannot drift, and the host never reports
 * a success that did not happen.
 */
export async function insertPlaylistExportNode<T>(
  addNode: () => T | undefined | null | false,
  removeUploadedAsset: () => Promise<void>,
): Promise<T | null> {
  const inserted = addNode();
  if (inserted) return inserted;
  try {
    await removeUploadedAsset();
  } catch {
    // Best effort: the orphan asset can still be removed from the library later.
  }
  return null;
}

export function exportedClipVideoDraft(durationSeconds: number): NodeFlowVideoDraft {
  return {
    model: "seedance-2.0",
    mode: "reference",
    duration: Math.min(NODE_FLOW_MAX_DRAFT_SECONDS, Math.max(1, Math.round(durationSeconds))),
    aspectRatio: "16:9",
  };
}

/**
 * Persist the exact source duration metadata on a freshly inserted clip node. When the metadata
 * commit is rejected (busy/conflict/history), the node is removed again and the uploaded asset is
 * deleted so callers never report success for a node that lacks its duration.
 */
export async function persistExportedClipDuration(args: {
  update: () => boolean;
  removeNode: () => void;
  removeAsset: () => Promise<void>;
}): Promise<boolean> {
  if (args.update()) return true;
  args.removeNode();
  try {
    await args.removeAsset();
  } catch {
    // Best effort: the orphan asset can still be removed from the library later.
  }
  return false;
}
