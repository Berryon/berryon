import type { NodeFlowMedia, NodeFlowNode } from "@repo/shared";
import { useLayoutEffect, useRef, useState } from "react";
import { loadCdnImage } from "@/lib/cdn-image";
import type { NodeFlowResultPreviewSnapshot } from "@/lib/node-flow-result-preview";
import type { NodeFlowResultBatch } from "@/lib/node-flow-results";

export interface GalleryResult {
  runId: string;
  media: NodeFlowMedia;
}
type Dimensions = { width: number; height: number };
type Batch = Pick<NodeFlowResultBatch, "runId" | "media">;

interface GallerySessionInput<Snapshot> {
  nodeId: string;
  open: boolean;
  mediaKey: string;
  committedUrl: string | undefined;
  displayUrl: string | undefined;
  preview: { runId: string; mediaId: string } | undefined;
  batches: readonly Batch[];
  capture: () => Snapshot;
}

interface GallerySessionActions<Snapshot> {
  index: (index: number) => void;
  restore: (nodeId: string, snapshot: Snapshot) => void;
  preview: (nodeId: string, result: GalleryResult, dimensions?: Dimensions) => boolean;
  select: (nodeId: string, result: GalleryResult) => boolean;
  close: (nodeId: string) => void;
  probe: (media: NodeFlowMedia, resolve: (dimensions: Dimensions) => void) => () => void;
}

/** Numeric batch state and one open-session snapshot; no document or global history ownership. */
export function createResultsGallerySession<Snapshot>(actions: GallerySessionActions<Snapshot>) {
  let input: GallerySessionInput<Snapshot> | null = null;
  let snapshot: { nodeId: string; value: Snapshot } | null = null;
  let opened = false;
  let index = 0;
  let token = 0;
  let cancelProbe: (() => void) | null = null;
  let probeTarget: { nodeId: string; result: GalleryResult; dimensions?: Dimensions } | null = null;
  const invalidate = () => {
    token += 1;
    cancelProbe?.();
    cancelProbe = null;
    probeTarget = null;
  };
  const matchesTarget = () => {
    if (!probeTarget || !input || input.nodeId !== probeTarget.nodeId) return false;
    const { result } = probeTarget;
    if (input.displayUrl !== result.media.url) return false;
    return input.preview
      ? input.preview.runId === result.runId && input.preview.mediaId === result.media.id
      : input.committedUrl === result.media.url;
  };
  const applyProbe = () => {
    if (!opened || !probeTarget?.dimensions || !matchesTarget()) return;
    const { nodeId, result, dimensions } = probeTarget;
    invalidate();
    actions.preview(nodeId, result, dimensions);
  };
  const setIndex = (next: number) => {
    if (index === next) return;
    index = next;
    actions.index(index);
  };
  const finish = () => {
    invalidate();
    const previous = snapshot;
    snapshot = null;
    opened = false;
    setIndex(0);
    if (previous) actions.restore(previous.nodeId, previous.value);
  };
  return {
    sync(next: GallerySessionInput<Snapshot>) {
      if (input && input.nodeId !== next.nodeId) finish();
      if (input?.nodeId === next.nodeId && input.mediaKey !== next.mediaKey) {
        invalidate();
        // A committed external selection supersedes this session's old baseline.
        snapshot = null;
      }
      input = next;
      if (next.open && !opened) {
        invalidate();
        opened = true;
        snapshot = { nodeId: next.nodeId, value: next.capture() };
        const found = next.batches.findIndex((batch) =>
          batch.media.some((media) => media.url === next.displayUrl),
        );
        setIndex(Math.max(0, found));
      } else if (!next.open && opened) finish();
      if (probeTarget) {
        if (!matchesTarget()) invalidate();
        else applyProbe();
      }
    },
    goToBatch(nextIndex: number) {
      if (!input || !opened || !Number.isInteger(nextIndex)) return;
      const batch = input.batches[nextIndex];
      const media = batch?.media[0];
      if (!batch || !media) return;
      invalidate();
      setIndex(nextIndex);
      const nodeId = input.nodeId;
      const result = { runId: batch.runId, media };
      const dimensions =
        media.width && media.height ? { width: media.width, height: media.height } : undefined;
      const pending = token;
      if (!actions.preview(nodeId, result, dimensions) || dimensions) return;
      if (pending !== token || !opened || input?.nodeId !== nodeId) return;
      probeTarget = { nodeId, result };
      cancelProbe = actions.probe(media, (resolved) => {
        if (pending !== token || !opened || !probeTarget) return;
        // A cached image may resolve before React commits our first preview echo.
        probeTarget.dimensions = resolved;
        applyProbe();
      });
    },
    select(result: GalleryResult) {
      if (!input) return false;
      invalidate();
      if (!actions.select(input.nodeId, result)) return false;
      snapshot = null;
      actions.close(input.nodeId);
      return true;
    },
    dispose() {
      const owner = input?.nodeId;
      const wasOpen = opened;
      finish();
      if (owner && wasOpen) actions.close(owner);
      input = null;
    },
  };
}

function probeImageDimensions(media: NodeFlowMedia, resolve: (dimensions: Dimensions) => void) {
  const image = loadCdnImage(media.url);
  let cancelled = false;
  let resolved = false;
  const complete = () => {
    if (!cancelled && !resolved && image.naturalWidth > 0 && image.naturalHeight > 0) {
      resolved = true;
      resolve({ width: image.naturalWidth, height: image.naturalHeight });
    }
  };
  image.onload = complete;
  if (image.complete) queueMicrotask(complete);
  return () => {
    cancelled = true;
    image.onload = null;
  };
}

interface ResultsGalleryOptions {
  node: NodeFlowNode;
  open: boolean;
  batches: readonly NodeFlowResultBatch[];
  displayMedia: NodeFlowMedia | null;
  captureSnapshot: (node: NodeFlowNode) => NodeFlowResultPreviewSnapshot;
  onOpenResults: (nodeId: string | null) => void;
  onPreviewResult: (
    nodeId: string,
    runId: string,
    mediaId: string,
    dimensions?: Dimensions,
  ) => boolean;
  onRestoreResultPreview: (nodeId: string, snapshot: NodeFlowResultPreviewSnapshot) => boolean;
  onSelectResult: (nodeId: string, runId: string, mediaId: string) => boolean;
}

export function useResultsGallery(options: ResultsGalleryOptions) {
  const live = useRef(options);
  live.current = options;
  const [batchIndex, setBatchIndex] = useState(0);
  const [session] = useState(() =>
    createResultsGallerySession<NodeFlowResultPreviewSnapshot>({
      index: setBatchIndex,
      restore: (nodeId, snapshot) => live.current.onRestoreResultPreview(nodeId, snapshot),
      preview: (nodeId, result, dimensions) =>
        live.current.onPreviewResult(nodeId, result.runId, result.media.id, dimensions),
      select: (nodeId, result) =>
        live.current.onSelectResult(nodeId, result.runId, result.media.id),
      close: (nodeId) => {
        if (live.current.node.id === nodeId && live.current.open) live.current.onOpenResults(null);
      },
      probe: (media, resolve) => {
        if (live.current.node.type !== "image") return () => {};
        return probeImageDimensions(media, resolve);
      },
    }),
  );
  const { node, open, batches, displayMedia, captureSnapshot } = options;
  useLayoutEffect(() => {
    session.sync({
      nodeId: node.id,
      open,
      mediaKey: JSON.stringify([node.media?.id, node.media?.url]),
      committedUrl: node.media?.url,
      displayUrl: displayMedia?.url,
      preview: node.resultPreview,
      batches,
      capture: () => captureSnapshot(node),
    });
  }, [session, node, open, displayMedia?.url, batches, captureSnapshot]);
  useLayoutEffect(() => () => session.dispose(), [session]);
  return { batchIndex, goToBatch: session.goToBatch, select: session.select };
}
