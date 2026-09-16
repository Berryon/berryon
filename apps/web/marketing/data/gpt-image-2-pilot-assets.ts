export const gptImage2PilotAssets = {
  voltLanePackshot: {
    id: "packshot",
    src: "/gpt-image-2/volt-lane-sneakers.webp",
    requestId: "01a0a972-81b1-7273-97fb-633db5a6ee30",
    width: 1280,
    height: 960,
  },
  northframeDesk: {
    id: "editorial",
    src: "/gpt-image-2/northframe-desk.webp",
    requestId: "01a0a974-b557-77b0-9169-25901fa2940e",
    width: 1536,
    height: 1024,
  },
  harborWatch: {
    id: "schematic",
    src: "/gpt-image-2/harbor-300-exploded.webp",
    requestId: "01a0a976-9981-76d2-8a3a-7137673dad3c",
    width: 1024,
    height: 1280,
  },
  overpassPoster: {
    id: "poster",
    src: "/gpt-image-2/fog-overpass-poster.webp",
    requestId: "01a0a978-9499-7d01-b509-933727b4fa06",
    width: 1536,
    height: 864,
  },
} as const;

export type GptImage2PilotAssetId = keyof typeof gptImage2PilotAssets;
export type GptImage2ShowcaseId = (typeof gptImage2PilotAssets)[GptImage2PilotAssetId]["id"];
