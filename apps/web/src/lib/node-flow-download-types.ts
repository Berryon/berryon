/**
 * Frozen contract for multi-selection downloads on /flows (matrix HI06-HI08).
 * Downloads are read-only: no generation request, no document mutation and no asset creation.
 */
export interface NodeFlowDownloadTarget {
  nodeId: string;
  mediaId: string;
  url: string;
  type: "image" | "video" | "audio";
  title: string;
  fileName: string;
}

export interface NodeFlowDownloadProgress {
  completed: number;
  total: number;
}

export interface NodeFlowDownloadResult {
  downloaded: number;
  failed: number;
}

export interface NodeFlowDownloadDeps {
  fetchBlob: (url: string, signal?: AbortSignal) => Promise<Blob>;
  saveBlob: (blob: Blob, fileName: string) => void;
  createZip: (
    files: readonly { fileName: string; blob: Blob }[],
  ) => Promise<{ blob: Blob; fileName: string }>;
  createObjectURL?: (blob: Blob) => string;
}

export const NODE_FLOW_DOWNLOAD_ZIP_FILE_NAME = "berryon-flow-assets.zip";
