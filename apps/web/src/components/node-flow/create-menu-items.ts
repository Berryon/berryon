import type { FlowIconName } from "./flow-icons";

export type NodeFlowMenuNodeType = "image" | "video" | "audio" | "text";
export interface PortMenuItem {
  title: string;
  description: string;
  icon: FlowIconName;
  nodeType: NodeFlowMenuNodeType;
}

const text: PortMenuItem = {
  title: "text",
  description: "textDescription",
  icon: "node-text",
  nodeType: "text",
};
const image: PortMenuItem = {
  title: "image",
  description: "imageDescription",
  icon: "node-image",
  nodeType: "image",
};
const generateText = { ...text, title: "generateText" };
const generateImage = { ...image, title: "generateImage" };
const generateVideo: PortMenuItem = {
  title: "generateVideo",
  description: "videoDescription",
  icon: "node-video",
  nodeType: "video",
};
const audio: PortMenuItem = {
  title: "audio",
  description: "audioDescription",
  icon: "output-audio",
  nodeType: "audio",
};
const generateAudio = { ...audio, title: "generateAudio", description: "generateAudioDescription" };
// Port menus only offer node types the editor can actually create.
const PORT_MENU_ITEMS: Record<
  NodeFlowMenuNodeType,
  Record<"input" | "output", readonly PortMenuItem[]>
> = {
  text: {
    input: [text, image],
    output: [generateText, generateImage, generateVideo, audio],
  },
  image: {
    input: [
      { ...generateText, description: "processTextDescription" },
      { ...image, title: "processImage", description: "processImageDescription" },
    ],
    output: [generateText, generateImage, generateVideo],
  },
  video: {
    input: [generateText, generateImage, generateVideo, generateAudio],
    output: [generateText, generateVideo],
  },
  audio: {
    input: [text],
    output: [generateVideo, text],
  },
};

export function getPortMenuItems(
  nodeType: NodeFlowMenuNodeType,
  direction: "input" | "output",
): readonly PortMenuItem[] {
  return PORT_MENU_ITEMS[nodeType][direction];
}
