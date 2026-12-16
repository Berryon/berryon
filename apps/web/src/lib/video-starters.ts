import { createNodeFlowDocument } from "@repo/shared";
import { createNodeFlowNode } from "./node-flow";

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
    { title: copy.first, prompt: copy.firstPrompt },
  );
  const second = createNodeFlowNode(
    starter === "narration" ? "audio" : "video",
    starter === "product" ? { x: 700, y: 0 } : { x: 350, y: 330 },
    { title: copy.second, prompt: copy.secondPrompt },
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
