export type NodeFlowMenuNodeType = "image" | "video" | "audio" | "text";
export interface PortMenuItem {
  title: string;
  nodeType: NodeFlowMenuNodeType;
}

const text: PortMenuItem = {
  title: "text",
  nodeType: "text",
};
const image: PortMenuItem = {
  title: "image",
  nodeType: "image",
};
const generateText = { ...text, title: "generateText" };
const generateImage = { ...image, title: "generateImage" };
const generateVideo: PortMenuItem = {
  title: "generateVideo",
  nodeType: "video",
};
const audio: PortMenuItem = {
  title: "audio",
  nodeType: "audio",
};
const generateAudio = { ...audio, title: "generateAudio" };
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
    input: [generateText, { ...image, title: "processImage" }],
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
