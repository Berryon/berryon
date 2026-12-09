import type { MarketingLocale } from "../lib/i18n";
import type { ToolPageExampleSection } from "./tool-page-examples";

const copy: Record<
  MarketingLocale,
  Pick<ToolPageExampleSection, "eyebrow" | "title" | "body" | "beforeLabel" | "afterLabel"> & {
    younger: { title: string; note: string; beforeAlt: string; afterAlt: string };
    older: { title: string; note: string; beforeAlt: string; afterAlt: string };
  }
> = {
  en: {
    eyebrow: "AGE EDIT EXAMPLES",
    title: "Different adults, different age directions.",
    body: "Illustrative creative examples, not a measured Berryon model test or a prediction. Upload your own adult portrait to see the actual result.",
    beforeLabel: "SOURCE",
    afterLabel: "ILLUSTRATIVE EDIT",
    younger: {
      title: "A younger adult look",
      note: "The edit keeps the portrait framing and clothing while shifting facial detail and hair toward a younger adult appearance.",
      beforeAlt: "Adult source portrait for a younger-look example",
      afterAlt: "Illustrative younger-adult edit of the same portrait",
    },
    older: {
      title: "A later-life look",
      note: "A second person and setting show a different aging direction. Inspect identity, expression, and background in any actual generation.",
      beforeAlt: "Second adult source portrait for an older-look example",
      afterAlt: "Illustrative older-adult edit of the second portrait",
    },
  },
  "zh-CN": {
    eyebrow: "年龄变化示例",
    title: "不同成年人，不同年龄方向。",
    body: "这些是创意示意图，不是 Berryon 模型的实测结果，也不预测未来外貌。上传自己的成年人肖像后，请以实际生成结果为准。",
    beforeLabel: "原图",
    afterLabel: "创意示意",
    younger: {
      title: "更年轻的成年人形象",
      note: "保留肖像构图和衣服，把面部细节与发型向更年轻的成年人形象调整。",
      beforeAlt: "用于年轻化示例的成年人肖像原图",
      afterAlt: "同一肖像的创意年轻化示意图",
    },
    older: {
      title: "年长时期的形象",
      note: "第二位人物与不同场景展示另一种年龄变化方向。实际生成时请检查身份特征、表情和背景。",
      beforeAlt: "用于年长化示例的第二张成年人肖像原图",
      afterAlt: "第二张肖像的创意年长化示意图",
    },
  },
  ja: {
    eyebrow: "年齢編集の例",
    title: "人物ごとに異なる年齢表現。",
    body: "創作的な参考例です。Berryon モデルの実測結果でも、将来の容姿の予測でもありません。自分の大人の肖像をアップロードし、実際の結果を確認してください。",
    beforeLabel: "元画像",
    afterLabel: "創作例",
    younger: {
      title: "若く見える大人の姿",
      note: "肖像の構図と服装を保ちながら、顔の細部と髪を若い大人の印象へ調整します。",
      beforeAlt: "若く見せる例に使用した大人の元画像",
      afterAlt: "同じ肖像を若く見せた創作例",
    },
    older: {
      title: "年齢を重ねた姿",
      note: "別の人物と場面で異なる変化を示します。実際の生成では顔立ち、表情、背景を確認してください。",
      beforeAlt: "年上に見せる例に使用した別の大人の元画像",
      afterAlt: "別の肖像を年上に見せた創作例",
    },
  },
  ko: {
    eyebrow: "나이 편집 예시",
    title: "인물마다 다른 나이 변화 방향.",
    body: "창작용 예시이며 Berryon 모델의 측정된 결과나 미래 외모 예측이 아닙니다. 자신의 성인 인물 사진을 올리고 실제 결과를 확인하세요.",
    beforeLabel: "원본",
    afterLabel: "창작 예시",
    younger: {
      title: "더 젊은 성인의 모습",
      note: "사진의 구도와 옷은 유지하고 얼굴 세부와 머리카락을 더 젊은 성인의 인상으로 조정합니다.",
      beforeAlt: "젊은 모습 예시에 사용한 성인 원본 사진",
      afterAlt: "같은 사진을 더 젊게 표현한 창작 예시",
    },
    older: {
      title: "나이 든 모습",
      note: "두 번째 인물과 장면으로 다른 변화 방향을 보여 줍니다. 실제 생성에서는 얼굴, 표정, 배경을 확인하세요.",
      beforeAlt: "나이 든 모습 예시에 사용한 두 번째 성인 원본 사진",
      afterAlt: "두 번째 사진을 더 나이 들어 보이게 표현한 창작 예시",
    },
  },
};

export function getAgeFilterExamples(locale: MarketingLocale): ToolPageExampleSection {
  const section = copy[locale];
  return {
    eyebrow: section.eyebrow,
    title: section.title,
    body: section.body,
    beforeLabel: section.beforeLabel,
    afterLabel: section.afterLabel,
    examples: [
      {
        ...section.younger,
        beforeSrc: "/ai-age-filter/portrait-source.webp",
        afterSrc: "/ai-age-filter/portrait-younger.webp",
        aspectRatio: "4 / 5",
      },
      {
        ...section.older,
        beforeSrc: "/ai-age-filter/second-source.webp",
        afterSrc: "/ai-age-filter/second-older.webp",
        aspectRatio: "4 / 5",
      },
    ],
  };
}
