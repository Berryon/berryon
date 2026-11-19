import type { MarketingLocale } from "../lib/i18n";
import type { ToolPageExampleSection } from "./tool-page-examples";

type FilterExampleCopy = Pick<
  ToolPageExampleSection,
  "eyebrow" | "title" | "body" | "beforeLabel" | "afterLabel"
> & {
  first: { title: string; note: string; beforeAlt: string; afterAlt: string };
  second: { title: string; note: string; beforeAlt: string; afterAlt: string };
};

const baldCopy: Record<MarketingLocale, FilterExampleCopy> = {
  en: {
    eyebrow: "BALD FILTER EXAMPLES",
    title: "Two adults, two bald edits.",
    body: "Illustrative creative edits, not a measured Berryon model test or a hair-loss prediction. Upload your own adult portrait to see the actual result.",
    beforeLabel: "SOURCE",
    afterLabel: "ILLUSTRATIVE EDIT",
    first: {
      title: "Short hair to bald",
      note: "The edit removes scalp hair and keeps the face, jacket, framing, and wall. Check the hairline shadow and head shape.",
      beforeAlt: "Adult with short hair before a bald-filter example",
      afterAlt: "Illustrative bald edit of the same adult",
    },
    second: {
      title: "Shoulder-length hair to bald",
      note: "A second adult and setting show a different head shape and hairline. Inspect identity, expression, and background in any actual generation.",
      beforeAlt: "Second adult with shoulder-length hair before a bald-filter example",
      afterAlt: "Illustrative bald edit of the second adult",
    },
  },
  "zh-CN": {
    eyebrow: "光头滤镜示例",
    title: "两位成年人，两种光头效果。",
    body: "这些是创意示意图，不是 Berryon 模型的实测结果，也不预测脱发。上传自己的成年人肖像后，请以实际生成结果为准。",
    beforeLabel: "原图",
    afterLabel: "创意示意",
    first: {
      title: "短发变光头",
      note: "编辑去掉头皮头发，保留五官、外套、构图和背景。请检查发际线阴影和头型。",
      beforeAlt: "用于光头滤镜示例的短发成年人原图",
      afterAlt: "同一成年人的创意光头效果",
    },
    second: {
      title: "中长发变光头",
      note: "第二位人物和不同场景展示另一种头型与发际线。实际生成时请检查身份特征、表情和背景。",
      beforeAlt: "用于光头滤镜示例的第二位中长发成年人原图",
      afterAlt: "第二位成年人的创意光头效果",
    },
  },
  ja: {
    eyebrow: "ボウズフィルターの例",
    title: "2人の大人、2つのボウズ編集。",
    body: "創作的な参考例です。Berryon モデルの実測結果でも、脱毛の予測でもありません。自分の大人の肖像をアップロードし、実際の結果を確認してください。",
    beforeLabel: "元画像",
    afterLabel: "創作例",
    first: {
      title: "短い髪からボウズへ",
      note: "頭皮の髪を除き、顔、ジャケット、構図、背景を保ちます。生え際の影と頭の形を確認してください。",
      beforeAlt: "ボウズフィルター例の短髪の大人の元画像",
      afterAlt: "同じ大人の創作的なボウズ編集",
    },
    second: {
      title: "肩までの髪からボウズへ",
      note: "別の人物と場面で、異なる頭の形と生え際を示します。実際の生成では顔立ち、表情、背景を確認してください。",
      beforeAlt: "ボウズフィルター例の肩までの髪の大人の元画像",
      afterAlt: "2人目の大人の創作的なボウズ編集",
    },
  },
  ko: {
    eyebrow: "대머리 필터 예시",
    title: "두 명의 성인, 두 가지 대머리 편집.",
    body: "창작용 예시이며 Berryon 모델의 측정된 결과나 탈모 예측이 아닙니다. 자신의 성인 인물 사진을 올리고 실제 결과를 확인하세요.",
    beforeLabel: "원본",
    afterLabel: "창작 예시",
    first: {
      title: "짧은 머리에서 대머리로",
      note: "두피의 머리카락을 제거하고 얼굴, 재킷, 구도, 배경은 유지합니다. 헤어라인 그림자와 머리 모양을 확인하세요.",
      beforeAlt: "대머리 필터 예시에 사용한 짧은 머리 성인 원본",
      afterAlt: "같은 성인의 창작 대머리 편집",
    },
    second: {
      title: "어깨 길이 머리에서 대머리로",
      note: "두 번째 인물과 장면으로 다른 머리 모양과 헤어라인을 보여 줍니다. 실제 생성에서는 얼굴, 표정, 배경을 확인하세요.",
      beforeAlt: "대머리 필터 예시에 사용한 어깨 길이 머리 성인 원본",
      afterAlt: "두 번째 성인의 창작 대머리 편집",
    },
  },
};

const buzzCutCopy: Record<MarketingLocale, FilterExampleCopy> = {
  en: {
    eyebrow: "BUZZ CUT FILTER EXAMPLES",
    title: "Two adults, two short crops.",
    body: "Illustrative creative edits, not a measured Berryon model test or a barber-exact preview. Upload your own adult portrait to see the actual result.",
    beforeLabel: "SOURCE",
    afterLabel: "ILLUSTRATIVE EDIT",
    first: {
      title: "Short hair to a 3–5 mm buzz",
      note: "The edit shortens the hair while keeping the face, shirt, framing, and light. Check the hairline and head shape.",
      beforeAlt: "Adult with short hair before a buzz-cut example",
      afterAlt: "Illustrative buzz-cut edit of the same adult",
    },
    second: {
      title: "Shoulder-length hair to a buzz cut",
      note: "A second adult shows how length removal changes the hairline and silhouette. Inspect identity, expression, and background in any actual generation.",
      beforeAlt: "Second adult with shoulder-length hair before a buzz-cut example",
      afterAlt: "Illustrative buzz-cut edit of the second adult",
    },
  },
  "zh-CN": {
    eyebrow: "寸头滤镜示例",
    title: "两位成年人，两种短寸效果。",
    body: "这些是创意示意图，不是 Berryon 模型的实测结果，也不是理发店级精确预览。上传自己的成年人肖像后，请以实际生成结果为准。",
    beforeLabel: "原图",
    afterLabel: "创意示意",
    first: {
      title: "短发变 3–5 毫米寸头",
      note: "编辑缩短头发，保留五官、衬衫、构图和光线。请检查发际线和头型。",
      beforeAlt: "用于寸头滤镜示例的短发成年人原图",
      afterAlt: "同一成年人的创意寸头效果",
    },
    second: {
      title: "中长发变寸头",
      note: "第二位人物展示去掉长度后发际线和轮廓的变化。实际生成时请检查身份特征、表情和背景。",
      beforeAlt: "用于寸头滤镜示例的第二位中长发成年人原图",
      afterAlt: "第二位成年人的创意寸头效果",
    },
  },
  ja: {
    eyebrow: "バズカットフィルターの例",
    title: "2人の大人、2つの短い刈り込み。",
    body: "創作的な参考例です。Berryon モデルの実測結果でも、理髪店のように正確なプレビューでもありません。自分の大人の肖像をアップロードし、実際の結果を確認してください。",
    beforeLabel: "元画像",
    afterLabel: "創作例",
    first: {
      title: "短い髪から3〜5mmのバズカットへ",
      note: "髪を短くし、顔、シャツ、構図、光を保ちます。生え際と頭の形を確認してください。",
      beforeAlt: "バズカット例の短髪の大人の元画像",
      afterAlt: "同じ大人の創作的なバズカット編集",
    },
    second: {
      title: "肩までの髪からバズカットへ",
      note: "2人目の人物で、長さを落としたときの生え際とシルエットの変化を示します。実際の生成では顔立ち、表情、背景を確認してください。",
      beforeAlt: "バズカット例の肩までの髪の大人の元画像",
      afterAlt: "2人目の大人の創作的なバズカット編集",
    },
  },
  ko: {
    eyebrow: "버즈컷 필터 예시",
    title: "두 명의 성인, 두 가지 짧은 컷.",
    body: "창작용 예시이며 Berryon 모델의 측정된 결과나 이발소 수준의 정확한 미리보기가 아닙니다. 자신의 성인 인물 사진을 올리고 실제 결과를 확인하세요.",
    beforeLabel: "원본",
    afterLabel: "창작 예시",
    first: {
      title: "짧은 머리에서 3–5mm 버즈컷으로",
      note: "머리를 짧게 다듬고 얼굴, 셔츠, 구도, 빛은 유지합니다. 헤어라인과 머리 모양을 확인하세요.",
      beforeAlt: "버즈컷 예시에 사용한 짧은 머리 성인 원본",
      afterAlt: "같은 성인의 창작 버즈컷 편집",
    },
    second: {
      title: "어깨 길이 머리에서 버즈컷으로",
      note: "두 번째 인물로 길이를 줄일 때 헤어라인과 실루엣이 어떻게 바뀌는지 보여 줍니다. 실제 생성에서는 얼굴, 표정, 배경을 확인하세요.",
      beforeAlt: "버즈컷 예시에 사용한 어깨 길이 머리 성인 원본",
      afterAlt: "두 번째 성인의 창작 버즈컷 편집",
    },
  },
};

function buildSection(copy: FilterExampleCopy, afterPrefix: string): ToolPageExampleSection {
  return {
    eyebrow: copy.eyebrow,
    title: copy.title,
    body: copy.body,
    beforeLabel: copy.beforeLabel,
    afterLabel: copy.afterLabel,
    examples: [
      {
        ...copy.first,
        beforeSrc: "/filter-examples/source-01.webp",
        afterSrc: `${afterPrefix}/result-01.webp`,
        aspectRatio: "4 / 5",
      },
      {
        ...copy.second,
        beforeSrc: "/filter-examples/source-02.webp",
        afterSrc: `${afterPrefix}/result-02.webp`,
        aspectRatio: "4 / 5",
      },
    ],
  };
}

export function getBaldFilterExamples(locale: MarketingLocale): ToolPageExampleSection {
  return buildSection(baldCopy[locale], "/bald-filter");
}

export function getBuzzCutFilterExamples(locale: MarketingLocale): ToolPageExampleSection {
  return buildSection(buzzCutCopy[locale], "/buzz-cut-filter");
}
