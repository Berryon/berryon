import { brandBriefKeys, fetchBrandBrief } from "@/hooks/use-brand-brief";
import { fetchProjectById, projectKeys } from "@/hooks/use-projects";
import { preloadCanvasI18n, preloadNodeFlowI18n } from "@/i18n";
import { queryClient } from "@/lib/query-client";

let canvasChunkPromise: Promise<typeof import("@/pages/canvas/index")> | null = null;
let nodeFlowChunkPromise: Promise<typeof import("@/pages/node-flow/index")> | null = null;

export function preloadCanvasPageChunk() {
  if (!canvasChunkPromise) {
    canvasChunkPromise = import("@/pages/canvas/index").catch((error) => {
      canvasChunkPromise = null;
      throw error;
    });
  }
  return canvasChunkPromise;
}

export function preloadNodeFlowPageChunk() {
  if (!nodeFlowChunkPromise) {
    nodeFlowChunkPromise = import("@/pages/node-flow/index").catch((error) => {
      nodeFlowChunkPromise = null;
      throw error;
    });
  }
  return nodeFlowChunkPromise;
}

const PREFETCH_STALE_TIME_MS = 15_000;

/**
 * Overlap lazy editor bundle download, route i18n namespaces, project payload fetch, and brand
 * brief lookup in one parallel wave — either on card hover/focus or immediately when CanvasLayout
 * mounts while session validation is still in flight.
 */
export function prefetchCanvasRoute(
  projectId: string | null | undefined,
  editorType: "canvas" | "flow" = "canvas",
) {
  if (editorType === "flow") {
    void preloadNodeFlowPageChunk().catch(() => {});
    void preloadNodeFlowI18n().catch(() => {});
  } else {
    void preloadCanvasPageChunk().catch(() => {});
    void preloadCanvasI18n().catch(() => {});
  }

  if (!projectId || projectId === "new") return;

  void queryClient.prefetchQuery({
    queryKey: projectKeys.detail(projectId),
    queryFn: () => fetchProjectById(projectId),
    staleTime: PREFETCH_STALE_TIME_MS,
  });

  if (editorType === "canvas") {
    void queryClient.prefetchQuery({
      queryKey: brandBriefKeys.detail(projectId),
      queryFn: () => fetchBrandBrief(projectId),
      staleTime: PREFETCH_STALE_TIME_MS,
    });
  }
}

export function parseEditorTargetFromPath(
  pathname: string,
): { editorType: "canvas" | "flow"; projectId: string } | null {
  const canvasMatch = /^\/canvas\/([^/]+)\/?$/.exec(pathname);
  if (canvasMatch?.[1] && canvasMatch[1] !== "new") {
    return { editorType: "canvas", projectId: canvasMatch[1] };
  }
  const flowMatch = /^\/flows\/([^/]+)\/?$/.exec(pathname);
  if (flowMatch?.[1] && flowMatch[1] !== "new") {
    return { editorType: "flow", projectId: flowMatch[1] };
  }
  return null;
}
