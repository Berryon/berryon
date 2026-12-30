import {
  type FLOW_SHOT_RATIOS,
  type NodeFlowDocument,
  planNodeFlowGroupExecution,
  syncNodeFlowVideoEdges,
  type VideoModelConfig,
  videoModelSchema,
} from "@repo/shared";
import { createNodeFlowNode } from "./node-flow";
import { videoModelQuote } from "./node-flow-model-quote";
import {
  type CastView,
  placeShotTable,
  readShotTable,
  type ShotTableView,
  type ShotTitles,
} from "./node-flow-shots";
import {
  getNodeFlowVideoDraftSettings,
  resolveNodeFlowVideoGeneration,
  switchNodeFlowVideoModel,
} from "./node-flow-video-settings";

type Ratio = (typeof FLOW_SHOT_RATIOS)[number];
type PlaceOptions = Parameters<typeof placeShotTable>[2];

const FRAME = {
  nodeId: "frame",
  mediaType: "image" as const,
  media: { id: "frame", url: "https://img.berryon.ai/frame.png" },
};

function firstFrameSettings(model: VideoModelConfig, aspectRatio: Ratio) {
  const draft = getNodeFlowVideoDraftSettings(createNodeFlowNode("video", { x: 0, y: 0 }), 0);
  return switchNodeFlowVideoModel({ ...draft, aspectRatio }, model.id, { images: 1, clips: 0 })
    .settings;
}

export function canAnimateShots(model: VideoModelConfig, aspectRatio: Ratio): boolean {
  if (!videoModelSchema.safeParse(model.id).success) return false;
  const video = firstFrameSettings(model, aspectRatio);
  if (video.mode !== "first-frame" || video.aspectRatio !== aspectRatio) return false;
  try {
    resolveNodeFlowVideoGeneration({ draft: { prompt: "", count: 1, video } }, [FRAME]);
    return true;
  } catch {
    return false;
  }
}

export function quoteShotVideoModel(model: VideoModelConfig, aspectRatio: Ratio) {
  return videoModelQuote(firstFrameSettings(model, aspectRatio), [FRAME], []);
}

const mediaIds = (view: ShotTableView) => {
  const used = (member: CastView) => view.shots.some((shot) => shot.castIds.includes(member.id));
  return [
    ...view.cast.filter(used).map((member) => member.nodeId),
    ...view.shots.flatMap((shot) => [shot.imageNodeId, shot.videoNodeId]),
  ].filter((id) => id !== undefined);
};

export function quoteShotTable(
  document: NodeFlowDocument,
  tableId: string,
  options: { titles: ShotTitles; newDraft?: PlaceOptions["newDraft"] },
): number | null {
  const result = placeShotTable(document, tableId, options);
  const placed = "error" in result ? document : syncNodeFlowVideoEdges(document, result.document);
  if ("error" in result && result.error === "full") return null;
  const view = readShotTable(placed, tableId);
  if (!view) return null;
  return (
    planNodeFlowGroupExecution(
      placed,
      { id: "shots", title: "", nodeIds: mediaIds(view) },
      { billingEnabled: true },
    )?.totalMicroUsd ?? null
  );
}
