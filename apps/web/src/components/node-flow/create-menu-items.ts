import type { FlowIconName } from "./reference-icons";

export type NodeFlowMenuNodeType = "image" | "video" | "audio" | "text";
type PortMenuAction =
  | { kind: "create"; nodeType: NodeFlowMenuNodeType }
  | { kind: "unavailable"; mode: "threeD" | "imageEditor" | "videoEdit" | "digitalHuman" };
export interface PortMenuItem {
  title: string;
  description: string;
  icon: FlowIconName;
  action: PortMenuAction;
}

const text: PortMenuItem = {
  title: "text",
  description: "textDescription",
  icon: "node-text",
  action: { kind: "create", nodeType: "text" },
};
const image: PortMenuItem = {
  title: "image",
  description: "imageDescription",
  icon: "node-image",
  action: { kind: "create", nodeType: "image" },
};
const generateText = { ...text, title: "generateText" };
const generateImage = { ...image, title: "generateImage" };
const generateVideo: PortMenuItem = {
  title: "generateVideo",
  description: "videoDescription",
  icon: "node-video",
  action: { kind: "create", nodeType: "video" },
};
const audio: PortMenuItem = {
  title: "audio",
  description: "audioDescription",
  icon: "output-audio",
  action: { kind: "create", nodeType: "audio" },
};
const generateAudio = { ...audio, title: "generateAudio", description: "generateAudioDescription" };
const threeD: PortMenuItem = {
  title: "threeD",
  description: "threeDDescription",
  icon: "output-3d",
  action: { kind: "unavailable", mode: "threeD" },
};

// Observed basic-node port menus; dedicated modes remain explicitly unavailable.
const PORT_MENU_ITEMS: Record<
  NodeFlowMenuNodeType,
  Record<"input" | "output", readonly PortMenuItem[]>
> = {
  text: {
    input: [text, image],
    output: [generateText, generateImage, generateVideo, audio, threeD],
  },
  image: {
    input: [
      { ...generateText, description: "processTextDescription" },
      { ...image, title: "processImage", description: "processImageDescription" },
    ],
    output: [
      generateText,
      generateImage,
      generateVideo,
      generateAudio,
      {
        title: "imageEditor",
        description: "imageEditorDescription",
        icon: "image-editor",
        action: { kind: "unavailable", mode: "imageEditor" },
      },
      threeD,
    ],
  },
  video: {
    input: [generateText, generateImage, generateAudio],
    output: [
      generateText,
      generateAudio,
      {
        title: "videoEdit",
        description: "videoEditDescription",
        icon: "edge-scissors",
        action: { kind: "unavailable", mode: "videoEdit" },
      },
      threeD,
    ],
  },
  audio: {
    input: [text],
    output: [
      generateVideo,
      {
        title: "digitalHuman",
        description: "digitalHumanDescription",
        icon: "output-digital-human",
        action: { kind: "unavailable", mode: "digitalHuman" },
      },
    ],
  },
};

export function getPortMenuItems(
  nodeType: NodeFlowMenuNodeType,
  direction: "input" | "output",
): readonly PortMenuItem[] {
  return PORT_MENU_ITEMS[nodeType][direction];
}
