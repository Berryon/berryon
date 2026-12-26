import type { AgentEffectSkillId } from "@repo/shared";
import type { MarketingLocale } from "@/site/lib/i18n";

type Demo = {
  route: `/${AgentEffectSkillId}`;
  beforeSrc: string;
  afterSrc: string;
  position: string;
  copy: Record<MarketingLocale, readonly [string, string]>;
};

export const homeSkills: readonly Demo[] = [
  {
    route: "/photo-to-crayon",
    beforeSrc: "/examples/hills.svg",
    afterSrc: "/examples/crayon.svg",
    position: "50% 50%",
    copy: {
      en: ["Crayon", "Sketch your subject with colored crayons."],
      "zh-CN": ["蜡笔画", "用彩色蜡笔画出主体。"],
      ja: ["クレヨン", "クレヨンで描きます。"],
      ko: ["크레용", "색색의 크레용으로 그립니다."],
    },
  },
  {
    route: "/photo-to-oil-painting",
    beforeSrc: "/examples/hills.svg",
    afterSrc: "/examples/oil.svg",
    position: "50% 50%",
    copy: {
      en: ["Oil painting", "Paint the subject with visible brush strokes."],
      "zh-CN": ["油画", "用油画笔触描绘主体。"],
      ja: ["油絵", "筆跡が残る油絵を描きます。"],
      ko: ["유화", "붓 자국이 보이는 유화로 그립니다."],
    },
  },
];
