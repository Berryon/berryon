export const gptImage2PilotAssets = {
  voltLanePackshot: {
    id: "packshot",
    src: "/gpt-image-2/volt-lane-sneakers.webp",
    requestId: "pending-fal-volt-lane-sneakers",
    width: 1152,
    height: 864,
  },
  northframeDesk: {
    id: "editorial",
    src: "/gpt-image-2/northframe-desk.webp",
    requestId: "pending-fal-northframe-desk",
    width: 1152,
    height: 864,
  },
  harborWatch: {
    id: "schematic",
    src: "/gpt-image-2/harbor-300-exploded.webp",
    requestId: "pending-fal-harbor-300-exploded",
    width: 864,
    height: 1152,
  },
  overpassPoster: {
    id: "poster",
    src: "/gpt-image-2/fog-overpass-poster.webp",
    requestId: "pending-fal-fog-overpass-poster",
    width: 864,
    height: 1152,
  },
} as const;

export type GptImage2PilotAssetId = keyof typeof gptImage2PilotAssets;
export type GptImage2ShowcaseId = (typeof gptImage2PilotAssets)[GptImage2PilotAssetId]["id"];
