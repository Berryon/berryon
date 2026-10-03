import { gptImage2PilotAssets } from "./gpt-image-2-pilot-assets";
import { nanoBanana2Assets } from "./nano-banana-2-assets";

const watch = gptImage2PilotAssets.voltLanePackshot;
const desk = gptImage2PilotAssets.northframeDesk;
const exploded = gptImage2PilotAssets.harborWatch;
const poster = gptImage2PilotAssets.overpassPoster;
const sneakers = nanoBanana2Assets.cherrySneakers;

/**
 * Above-fold stills for /prompts.
 * The racing-sneaker prompt card reuses the field-watch file, so this strip
 * uses the published cherry-red Nano Banana 2 still instead of repeating it.
 * Skincare packshots stay in the library below the strip.
 */
export const promptLibraryProof = [
  {
    id: "watch",
    slug: "navy-field-watch-packshot",
    src: watch.src,
    width: watch.width,
    height: watch.height,
  },
  {
    id: "sneakers",
    href: "/nano-banana-2",
    src: sneakers.src,
    width: sneakers.width,
    height: sneakers.height,
  },
  {
    id: "desk",
    slug: "northframe-desk",
    src: desk.src,
    width: desk.width,
    height: desk.height,
  },
  {
    id: "exploded",
    slug: "harbor-300-exploded",
    src: exploded.src,
    width: exploded.width,
    height: exploded.height,
  },
  {
    id: "poster",
    slug: "fog-overpass-poster",
    src: poster.src,
    width: poster.width,
    height: poster.height,
  },
] as const;

export type PromptLibraryProofId = (typeof promptLibraryProof)[number]["id"];
