import type { MarketingLocale } from "../../lib/i18n";

export const ageFilterHeroCopy: Record<
  MarketingLocale,
  {
    source: string;
    younger: string;
    older: string;
    note: string;
    sourceAlt: string;
    youngerAlt: string;
    olderAlt: string;
  }
> = {
  en: {
    source: "SOURCE · ADULT",
    younger: "YOUNGER LOOK",
    older: "OLDER LOOK",
    note: "Illustrative age edits, not a prediction of anyone's future appearance.",
    sourceAlt: "Illustrative source portrait of an adult",
    youngerAlt: "Illustrative edit of the same adult with a younger look",
    olderAlt: "Illustrative edit of the same adult with an older look",
  },
  "zh-CN": {
    source: "原图 · 成年人",
    younger: "更年轻的样子",
    older: "更年长的样子",
    note: "创意年龄变化示意图，并非对任何人未来外貌的预测。",
    sourceAlt: "成年人肖像示意原图",
    youngerAlt: "同一位成年人更年轻形象的创意示意图",
    olderAlt: "同一位成年人更年长形象的创意示意图",
  },
  ja: {
    source: "元画像 · 大人",
    younger: "若く見える姿",
    older: "年上に見える姿",
    note: "創作的な年齢編集の参考例で、将来の容姿の予測ではありません。",
    sourceAlt: "大人の肖像の参考元画像",
    youngerAlt: "同じ大人を若く見せた創作的な参考画像",
    olderAlt: "同じ大人を年上に見せた創作的な参考画像",
  },
  ko: {
    source: "원본 · 성인",
    younger: "더 젊은 모습",
    older: "더 나이 든 모습",
    note: "창작용 나이 변화 예시이며 실제 미래 외모를 예측하지 않습니다.",
    sourceAlt: "성인 인물 사진의 예시 원본",
    youngerAlt: "같은 성인을 더 젊게 표현한 창작 예시",
    olderAlt: "같은 성인을 더 나이 들어 보이게 표현한 창작 예시",
  },
};
