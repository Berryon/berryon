import { isAgentProductSkillId } from "@repo/shared";
import { brandBoard as en } from "@/locales/en/brand-board";
import { brandBoard as zh } from "@/locales/zh-CN/brand-board";
import { styleCollection } from "../../../marketing/data/style-cards";

const brandBoardCard = {
  id: "logo-brand-board",
  route: "/logo-brand-board",
  beforeSrc: "/assets/brand-board/sill-logo.webp",
  afterSrc: "/assets/brand-board/sill.webp",
  position: "center",
  copy: {
    en: [en.title, en.description],
    "zh-CN": [zh.title, zh.description],
    ja: [en.title, en.description],
    ko: [en.title, en.description],
  },
} as const;

export const homeSkills = [brandBoardCard, ...styleCollection].filter((style) =>
  isAgentProductSkillId(style.route.slice(1)),
);
