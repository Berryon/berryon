import { createNodeFlowDocument, type NodeFlowDocument } from "@repo/shared";
import { createNodeFlowNode } from "@/lib/node-flow";
import { createHistoryInsertMedia, HISTORY_TASK_TITLE_MAX } from "@/lib/node-flow-history-insert";
import { getStudioTaskPrompt, type StudioTask } from "./studio-api";

export function createStudioFlowDocument(
  task: StudioTask,
  mediaId: string,
  fallbackTitle: string,
): NodeFlowDocument | null {
  const result = task.results?.find((item) => item.mediaId === mediaId);
  const media = result && createHistoryInsertMedia(result);
  if (!media || (result.mediaType !== "image" && result.mediaType !== "video")) return null;
  const title = getStudioTaskPrompt(task).slice(0, HISTORY_TASK_TITLE_MAX) || fallbackTitle;
  return {
    ...createNodeFlowDocument(),
    viewportInitialized: false,
    nodes: [createNodeFlowNode(result.mediaType, { x: 0, y: 0 }, { media, title })],
  };
}
