import { modelProfileExamples } from "./model-profiles/examples";

export const kling40Route = "/kling-4-0";

export const kling40Guide = "https://kling.ai/blog/kling-4-ai-video-model";

/** Posters sit beside the published prompts on the September 30, 2026 guide. */
export const kling40Stills = {
  fight: {
    src: "https://static-36.klingai-cdn-aws.com/kling-blog/file/087b658bac572e29e3d3ac8662c27b32dad8725bf63caa39477016b22812429c.jpg",
    width: 2560,
    height: 1440,
    prompt: "A woman defeats five men one after another in a hotel lobby.",
  },
  dragon: {
    src: "https://static--87.klingai-cdn-aws.com/kling-blog/file/2f545eac6ac72d7ddebfa1f1f4514775f4b993bdfec7127c3feb3eb104c05954.jpg",
    width: 2560,
    height: 1440,
    prompt: "A giant dragon stands atop a cliff, roaring at the burning city below.",
  },
} as const;

export const kling40Sources = [
  { href: "https://kling.ai/feature/kling-4-ai-video-generation", id: "feature" },
  { href: kling40Guide, id: "guide" },
  { href: "https://kling.ai/blog/kling-4-vs-3", id: "compare" },
  {
    href: "https://kling.ai/blog/kling40-kling-visual-realism-creative-control-introducing-storytelling",
    id: "intro",
  },
  { href: "https://klingai.com/document-api/llms.txt", id: "api" },
] as const;

const kling30ProofIds = ["kling-3-0-kite", "kling-3-0-motion"] as const;

export function getKling30Proofs() {
  return kling30ProofIds.map((id) => {
    const example = modelProfileExamples.find((item) => item.id === id);
    if (!example?.poster) throw new Error(`Missing Kling 3.0 proof: ${id}`);
    return example;
  });
}
