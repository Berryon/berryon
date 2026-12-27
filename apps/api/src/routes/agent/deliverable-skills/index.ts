import type { DeliverableSkillDefinition } from "@repo/shared";
import brandMerchMockups from "./brand-merch-mockups.skill";
import launchCampaignPack from "./launch-campaign-pack.skill";
import productListingPack from "./product-listing-pack.skill";
import socialCarouselPack from "./social-carousel-pack.skill";

export type DeliverableSkillRegistration = Omit<
  DeliverableSkillDefinition,
  "version" | "snapshotVersion"
>;

const DELIVERABLE_SKILLS: readonly DeliverableSkillRegistration[] = [
  brandMerchMockups,
  launchCampaignPack,
  productListingPack,
  socialCarouselPack,
];

// Static registration keeps skill loading compatible with bundled desktop builds
// where runtime filesystem scans of source directories are unavailable.
export function loadDeliverableSkills(): DeliverableSkillRegistration[] {
  return [...DELIVERABLE_SKILLS];
}
