export const gptImage2PilotAssets = {
  yuzuHero: {
    id: "yuzu",
    src: "/home-capabilities/compare-gpt-image-2.webp",
    requestId: "task_01M16KSEQPGF58BFZ969M3S0QF",
    width: 1024,
    height: 768,
  },
  processMap: {
    id: "process",
    src: "/prompts/real/process-map-infographic.webp",
    requestId: "019e01c5-3338-7770-b80f-37fc4966b082",
    width: 1024,
    height: 1280,
  },
  comparison: {
    id: "comparison",
    src: "/prompts/real/comparison-infographic.webp",
    requestId: "019e017d-f475-7773-b6a0-cf7c79903bb9",
    width: 1024,
    height: 1280,
  },
  framework: {
    id: "framework",
    src: "/prompts/real/framework-matrix-card.webp",
    requestId: "019e01c8-6697-74a0-aade-f46de7183025",
    width: 1024,
    height: 1024,
  },
  streetFrame: {
    id: "street",
    src: "/prompts/real/moody-street-motion-poster.webp",
    requestId: "019e01ce-6c7c-7543-a0a4-99745b93504e",
    width: 1536,
    height: 864,
  },
} as const;

export type GptImage2PilotAssetId = keyof typeof gptImage2PilotAssets;
export type GptImage2ShowcaseId = (typeof gptImage2PilotAssets)[GptImage2PilotAssetId]["id"];
