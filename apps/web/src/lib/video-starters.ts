import { createNodeFlowDocument, type NodeFlowVideoDraft } from "@repo/shared";
import { createNodeFlowNode } from "./node-flow";

import { getNodeFlowImageModelDefaults } from "./node-flow-image-models";

export const SELF_HOST_IMAGE_MODEL = "nano-banana-2";
export function selfHostVideoDraft(hasFrame = false): NodeFlowVideoDraft {
  return {
    model: "kling-v3-pro",
    duration: 5,
    aspectRatio: "16:9",
    mode: hasFrame ? "first-frame" : "text",
  };
}

export const VIDEO_STARTERS = ["product", "travel", "narration"] as const;
export type VideoStarter = (typeof VIDEO_STARTERS)[number];

export function parseVideoStarter(value: string | null) {
  return VIDEO_STARTERS.find((starter) => starter === value);
}

export function createVideoStarter(
  starter: VideoStarter,
  copy: {
    title: string;
    text: string;
    first: string;
    second: string;
    firstPrompt: string;
    secondPrompt: string;
  },
  selfHost = false,
) {
  const document = createNodeFlowDocument();
  document.viewportInitialized = false;
  const source = createNodeFlowNode(
    "text",
    { x: 0, y: starter === "product" ? 0 : 165 },
    { title: copy.title, text: copy.text },
  );
  const first = createNodeFlowNode(
    starter === "product" ? "image" : "video",
    { x: 350, y: 0 },
    {
      title: copy.first,
      prompt: copy.firstPrompt,
      ...(selfHost &&
        (starter === "product"
          ? { image: getNodeFlowImageModelDefaults(SELF_HOST_IMAGE_MODEL)! }
          : { video: selfHostVideoDraft() })),
    },
  );
  const second = createNodeFlowNode(
    starter === "narration" ? "audio" : "video",
    starter === "product" ? { x: 700, y: 0 } : { x: 350, y: 330 },
    {
      title: copy.second,
      prompt: copy.secondPrompt,
      ...(selfHost &&
        starter !== "narration" && { video: selfHostVideoDraft(starter === "product") }),
    },
  );
  document.nodes = [source, first, second];
  document.edges = [
    { id: crypto.randomUUID(), source: source.id, target: first.id },
    {
      id: crypto.randomUUID(),
      source: starter === "product" ? first.id : source.id,
      target: second.id,
    },
  ];
  return document;
}
