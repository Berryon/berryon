export const SOCIAL_IMAGE_ROUTE = "/social-media-image-resizer";

// Output sizes are Berryon presets, not a ranking or reach guarantee.
export const socialPlatforms = [
  { id: "instagram", name: "Instagram", source: "https://help.instagram.com/1631821640426723" },
  { id: "xiaohongshu", name: "小红书 / RED", source: null },
  { id: "x", name: "X", source: "https://help.x.com/en/using-x/posting-gifs-and-pictures" },
  {
    id: "pinterest",
    name: "Pinterest",
    source: "https://help.pinterest.com/en/business/article/pinterest-product-specs",
  },
  {
    id: "linkedin",
    name: "LinkedIn",
    source:
      "https://www.linkedin.com/help/linkedin/answer/a527229/sharing-photos-or-videos?lang=en",
  },
  {
    id: "facebook",
    name: "Facebook",
    source: "https://www.facebook.com/business/ads-guide/image/facebook-feed",
  },
] as const;
export type SocialPlatformId = (typeof socialPlatforms)[number]["id"];
export type SocialPlacement = "portrait" | "square" | "story" | "landscape" | "pin";
export interface SocialPreset {
  id: string;
  platform: SocialPlatformId;
  placement: SocialPlacement;
  width: number;
  height: number;
  ratio: string;
}
export const socialPresets: readonly SocialPreset[] = [
  {
    id: "instagram-portrait",
    platform: "instagram",
    placement: "portrait",
    width: 1080,
    height: 1350,
    ratio: "4:5",
  },
  {
    id: "instagram-square",
    platform: "instagram",
    placement: "square",
    width: 1080,
    height: 1080,
    ratio: "1:1",
  },
  {
    id: "instagram-story",
    platform: "instagram",
    placement: "story",
    width: 1080,
    height: 1920,
    ratio: "9:16",
  },
  {
    id: "xiaohongshu-portrait",
    platform: "xiaohongshu",
    placement: "portrait",
    width: 1080,
    height: 1440,
    ratio: "3:4",
  },
  {
    id: "xiaohongshu-square",
    platform: "xiaohongshu",
    placement: "square",
    width: 1080,
    height: 1080,
    ratio: "1:1",
  },
  {
    id: "x-landscape",
    platform: "x",
    placement: "landscape",
    width: 1600,
    height: 900,
    ratio: "16:9",
  },
  { id: "x-square", platform: "x", placement: "square", width: 1080, height: 1080, ratio: "1:1" },
  {
    id: "pinterest-pin",
    platform: "pinterest",
    placement: "pin",
    width: 1000,
    height: 1500,
    ratio: "2:3",
  },
  {
    id: "linkedin-square",
    platform: "linkedin",
    placement: "square",
    width: 1080,
    height: 1080,
    ratio: "1:1",
  },
  {
    id: "linkedin-portrait",
    platform: "linkedin",
    placement: "portrait",
    width: 1080,
    height: 1350,
    ratio: "4:5",
  },
  {
    id: "facebook-portrait",
    platform: "facebook",
    placement: "portrait",
    width: 1080,
    height: 1350,
    ratio: "4:5",
  },
  {
    id: "facebook-square",
    platform: "facebook",
    placement: "square",
    width: 1080,
    height: 1080,
    ratio: "1:1",
  },
  {
    id: "facebook-story",
    platform: "facebook",
    placement: "story",
    width: 1080,
    height: 1920,
    ratio: "9:16",
  },
];
