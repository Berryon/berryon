import { DELIVERABLE_PACK_SKILLS_ENABLED, type OfficialSkillId } from "@repo/shared";
import type { ChatComposerMode } from "@/stores/use-agent-store";

type ChatModeContentKey = "agent" | "image" | "video";

interface ChatModeContent {
  contentKey: ChatModeContentKey;
  starterPromptKeys: readonly string[];
  starterCovers: Readonly<Record<string, string>>;
  starterSkillIds?: Readonly<Record<string, OfficialSkillId>>;
}

const STUDIO_COVERS = {
  ceramicHero:
    "https://img.berryon.ai/marketing/pdp-packs/ceramic-dripper/b2bfbfed0502a32e/c1.webp",
  ceramicDetail:
    "https://img.berryon.ai/marketing/pdp-packs/ceramic-dripper/a465003d58cf77e1/c1.webp",
  tinPackaging:
    "https://img.berryon.ai/marketing/seo/fab7318660b4fefe/model-profiles/nano-banana-pro-bilingual-tin.webp",
  sneakerDirections:
    "https://img.berryon.ai/marketing/seo/d3cf7416c3c9343c/model-profiles/nano-banana-pro-sneaker-board.webp",
  editorialDesk:
    "https://img.berryon.ai/marketing/seo/736c38ab863f4d88/model-profiles/nano-banana-pro-berryon-desk.webp",
  videoRamen:
    "https://img.berryon.ai/marketing/seo/2e9c64730f103fdd/model-profiles/veo-3-1-ramen-pour-poster.webp",
  videoViolin:
    "https://img.berryon.ai/marketing/seo/48fe0c98bc5436e0/model-profiles/veo-3-1-platform-violin-poster.webp",
  videoNightAlley:
    "https://img.berryon.ai/marketing/seo/b24f888a72867b93/model-profiles/veo-3-1-alley-bike-poster.webp",
  videoCoastDrone:
    "https://img.berryon.ai/marketing/seo/768adcf1b4342cdd/model-profiles/veo-3-1-coast-drone-poster.webp",
} as const;

export const CHAT_MODE_CONTENT: Record<ChatComposerMode, ChatModeContent> = {
  agent: {
    contentKey: "agent",
    // Deliverable-pack starters stay hidden until DELIVERABLE_PACK_SKILLS_ENABLED is rebuilt on.
    starterPromptKeys: DELIVERABLE_PACK_SKILLS_ENABLED
      ? ["campaign", "mockup", "listing", "carousel"]
      : [],
    starterSkillIds: {
      campaign: "launch-campaign-pack",
      mockup: "brand-merch-mockups",
      listing: "product-listing-pack",
      carousel: "social-carousel-pack",
    },
    starterCovers: {
      campaign: STUDIO_COVERS.ceramicHero,
      mockup: STUDIO_COVERS.tinPackaging,
      listing: STUDIO_COVERS.sneakerDirections,
      carousel: STUDIO_COVERS.editorialDesk,
    },
  },
  "generate-image": {
    contentKey: "image",
    starterPromptKeys: ["productVisual", "socialPoster", "referenceRestyle", "editorialSet"],
    starterCovers: {
      productVisual: STUDIO_COVERS.ceramicDetail,
      socialPoster: STUDIO_COVERS.tinPackaging,
      referenceRestyle: STUDIO_COVERS.sneakerDirections,
      editorialSet: STUDIO_COVERS.editorialDesk,
    },
  },
  "generate-video": {
    contentKey: "video",
    starterPromptKeys: ["productCamera", "animateReference", "cinematicScene", "aerialReveal"],
    starterCovers: {
      productCamera: STUDIO_COVERS.videoRamen,
      animateReference: STUDIO_COVERS.videoViolin,
      cinematicScene: STUDIO_COVERS.videoNightAlley,
      aerialReveal: STUDIO_COVERS.videoCoastDrone,
    },
  },
};

export function getChatModePlaceholderKey(mode: ChatComposerMode, hasSelection: boolean) {
  const { contentKey } = CHAT_MODE_CONTENT[mode];
  const stateKey = hasSelection ? "placeholderWithSelection" : "placeholderDefault";
  return `chat.modeContent.${contentKey}.${stateKey}`;
}
