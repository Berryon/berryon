import { modelProfileExamples } from "./model-profiles/examples";

export const minimaxH3Route = "/minimax-h3";

export const minimaxH3Research = "https://www.minimax.io/blog/minimax-h3";

/** Supplier ids. Berryon generates with MiniMax-H3 as `minimax-h3`. Max is not wired. */
export const minimaxH3ModelIds = ["MiniMax-H3", "MiniMax-H3-Max"] as const;

/**
 * Reference still labeled Image 2 on the July 31, 2026 research post.
 * It is an input on that page, shown beside the published prompt.
 */
export const minimaxH3Still = {
  src: "https://filecdn.minimax.chat/public/h3-en-v2-image-000-1785473644038.png",
  width: 2488,
  height: 1408,
} as const;

/** Clip the same post places under the heading H3-Generated Video. */
export const minimaxH3Clip =
  "https://filecdn.minimax.chat/public/h3-en-v2-video-003-1785473642166.mp4";

export const minimaxH3Prompt =
  "Reference the Hitchcock camera movement from Video 1, have the character in Image 2 sing, with the vocals matching Audio 3.";

export const minimaxH3Sources = [
  { href: "https://platform.minimax.io/docs/guides/video-generation", id: "guide" },
  {
    href: "https://platform.minimax.io/docs/api-reference/video-generation-v2-create",
    id: "create",
  },
  { href: minimaxH3Research, id: "research" },
  { href: "https://platform.minimax.io/docs/api-reference/video-generation-t2v", id: "v1" },
] as const;

const canvasProofIds = ["kling-3-0-kite", "happy-horse-robot"] as const;

export function getMinimaxH3CanvasProofs() {
  return canvasProofIds.map((id) => {
    const example = modelProfileExamples.find((item) => item.id === id);
    if (!example?.poster) throw new Error(`Missing MiniMax H3 canvas proof: ${id}`);
    return example;
  });
}
