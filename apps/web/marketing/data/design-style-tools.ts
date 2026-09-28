import type { MarketingLocale } from "../lib/i18n";
import type { MarketingToolPage } from "./schemas";
import type { ToolPageExampleSection } from "./tool-page-examples";
import type { ToolPageStandardSections } from "./tool-page-standard-sections";

export const designStyleSlugs = ["ai-dreamcore-generator", "ai-fauvism-generator"] as const;
type DesignStyleSlug = (typeof designStyleSlugs)[number];

export function getDesignStyleTryExampleLabel(locale: MarketingLocale) {
  return {
    en: "Try example photo",
    "zh-CN": "试用示例照片",
    ja: "サンプル写真を試す",
    ko: "예시 사진 사용하기",
  }[locale];
}

type Copy = {
  title: string;
  description: string;
  difference: [string, string];
  output: [string, string];
  exampleTitle: string;
  exampleNote: string;
};

const copy: Record<MarketingLocale, Record<DesignStyleSlug, Copy>> = {
  en: {
    "ai-dreamcore-generator": {
      title: "AI Dreamcore Generator",
      description:
        "Turn your photo into a dreamlike scene while keeping its subject recognizable. Upload one photo; the luminous dreamcore direction is applied automatically.",
      difference: [
        "Is this just a blur or pastel filter?",
        "No. The style reimagines the setting and light around the recognizable subject. Soft haze, pearlescent highlights, and selective prismatic details support the scene rather than covering the photo.",
      ],
      output: [
        "Will the subject stay exactly the same?",
        "The tool aims to preserve the subject, pose, and composition, but AI can change small details. Inspect faces, clothing, and objects before using the result.",
      ],
      exampleTitle: "A familiar subject in an unfamiliar dream",
      exampleNote:
        "AI style study from the source photo. The setting and light are reimagined while the subject remains recognizable; your result may differ.",
    },
    "ai-fauvism-generator": {
      title: "AI Fauvism Generator",
      description:
        "Repaint a photo with vivid non-natural colors and loose, bold brushwork. Upload one photo; the expressive painting direction is applied automatically.",
      difference: [
        "Is this a color filter?",
        "No. The style rebuilds the scene as expressive painted color planes and visible brushstrokes while keeping the subject and composition readable.",
      ],
      output: [
        "Will it copy a particular artist?",
        "No artist is selected or named. The result is an AI painting inspired by broad Fauvist color and brushwork principles; inspect changed details before using it.",
      ],
      exampleTitle: "The same composition in expressive color",
      exampleNote:
        "AI style study from the source photo. Bold, non-natural color planes and brushwork remake the scene; your result may differ.",
    },
  },
  "zh-CN": {
    "ai-dreamcore-generator": {
      title: "AI 梦核生成器",
      description:
        "把照片中的主体带入如梦似幻的新场景，同时保留可辨认的特征。上传一张照片，即可自动应用柔光梦核风格。",
      difference: [
        "这只是模糊或粉彩滤镜吗？",
        "不是。工具会围绕可辨认的主体重新构想环境和光线。柔和薄雾、珠光高光和少量棱镜细节服务于场景，而不是简单盖在照片上。",
      ],
      output: [
        "主体会完全保持不变吗？",
        "工具会尽量保留主体、姿态和构图，但 AI 可能改变细节。使用前请检查面部、服装和物品。",
      ],
      exampleTitle: "熟悉的主体，陌生的梦境",
      exampleNote:
        "基于展示原图制作的 AI 风格示意。环境和光线经过重新构想，主体仍可辨认；你的生成结果可能不同。",
    },
    "ai-fauvism-generator": {
      title: "AI 野兽派风格生成器",
      description:
        "用鲜明的非自然色彩和松散有力的笔触重新画出照片。上传一张照片，即可自动应用富有表现力的绘画风格。",
      difference: [
        "这只是调色滤镜吗？",
        "不是。工具会把场景重画成有表现力的色面和可见笔触，同时保留主体与构图的辨识度。",
      ],
      output: [
        "会模仿某位画家吗？",
        "不会指定或提及画家。结果参考野兽派宽泛的用色和笔触特征；使用前请检查变化的细节。",
      ],
      exampleTitle: "相同构图，强烈色彩",
      exampleNote:
        "基于展示原图制作的 AI 风格示意。鲜明的非自然色面和笔触重画场景；你的生成结果可能不同。",
    },
  },
  ja: {
    "ai-dreamcore-generator": {
      title: "AI ドリームコア生成ツール",
      description:
        "写真の被写体を見分けられるまま、夢のような新しい場面へ。写真を1枚アップロードすると、柔らかな光のスタイルが自動で適用されます。",
      difference: [
        "ぼかしやパステルのフィルターですか？",
        "いいえ。被写体を保ち、周囲の場所と光を描き直します。柔らかな霞や真珠色の光、控えめなプリズムの輝きが場面を支えます。",
      ],
      output: [
        "被写体は完全に同じになりますか？",
        "被写体、ポーズ、構図を保つことを目指しますが、細部が変わる場合があります。顔、服、物を確認してください。",
      ],
      exampleTitle: "見慣れた被写体を夢の場所へ",
      exampleNote:
        "表示した元写真から作成したAIスタイルの参考例です。場所と光を描き直しても被写体は見分けられます。実際の結果は異なる場合があります。",
    },
    "ai-fauvism-generator": {
      title: "AI フォーヴィスム生成ツール",
      description:
        "写真を鮮やかな非現実の色面と大胆な筆致で描き直します。写真を1枚アップロードするだけでスタイルを適用できます。",
      difference: [
        "色のフィルターですか？",
        "いいえ。被写体と構図を読み取れるまま、色面と見える筆致で場面全体を描き直します。",
      ],
      output: [
        "特定の画家を模倣しますか？",
        "画家の指定や名前は使いません。フォーヴィスムの広い色彩と筆致の特徴を参考にしたAI絵画です。細部を確認してください。",
      ],
      exampleTitle: "同じ構図を大胆な色彩で",
      exampleNote:
        "表示した元写真から作成したAIスタイルの参考例です。鮮やかな色面と筆致で描き直しています。実際の結果は異なる場合があります。",
    },
  },
  ko: {
    "ai-dreamcore-generator": {
      title: "AI 드림코어 생성기",
      description:
        "사진의 피사체를 알아볼 수 있게 유지하면서 꿈같은 새로운 장면으로 바꾸세요. 사진 한 장을 올리면 부드러운 빛의 스타일이 자동 적용됩니다.",
      difference: [
        "흐림 효과나 파스텔 필터인가요?",
        "아니요. 피사체는 알아볼 수 있게 두고 장소와 빛을 다시 그립니다. 부드러운 안개, 진주빛 하이라이트와 절제된 프리즘 빛이 장면을 만듭니다.",
      ],
      output: [
        "피사체가 정확히 같게 유지되나요?",
        "피사체, 자세와 구도를 유지하려 하지만 작은 부분은 달라질 수 있어요. 얼굴, 옷과 물체를 확인하세요.",
      ],
      exampleTitle: "익숙한 피사체, 낯선 꿈의 장소",
      exampleNote:
        "표시된 원본 사진으로 만든 AI 스타일 참고 예시입니다. 장소와 빛을 다시 그려도 피사체는 알아볼 수 있습니다. 실제 결과는 다를 수 있어요.",
    },
    "ai-fauvism-generator": {
      title: "AI 야수파 스타일 생성기",
      description:
        "사진을 선명한 비현실적 색면과 대담하고 자유로운 붓질로 다시 그리세요. 사진 한 장만 올리면 스타일이 자동 적용됩니다.",
      difference: [
        "색상 필터인가요?",
        "아니요. 피사체와 구도를 읽을 수 있게 유지하면서 색면과 드러나는 붓질로 장면 전체를 다시 그립니다.",
      ],
      output: [
        "특정 화가를 모방하나요?",
        "화가를 지정하거나 이름을 사용하지 않습니다. 야수파의 넓은 색채와 붓질 원리를 참고한 AI 그림이므로 바뀐 세부 사항을 확인하세요.",
      ],
      exampleTitle: "같은 구도, 대담한 색채",
      exampleNote:
        "표시된 원본 사진으로 만든 AI 스타일 참고 예시입니다. 선명한 색면과 붓질로 장면을 다시 그렸으며 실제 결과는 다를 수 있어요.",
    },
  },
};

const shared = {
  en: {
    cost: [
      "Is generation free?",
      "Local preview is free. AI generation requires sign-in and Berryon credits; the estimate appears before you submit.",
    ],
    files: [
      "Which photo can I use?",
      "Upload one clear JPG, PNG, or WebP that you own or have permission to edit.",
    ],
    examples: "See the photo transformation",
    before: "SOURCE PHOTO",
    after: "AI STYLE STUDY",
    steps: [
      ["Upload a photo", "Choose one clear photo you own or have permission to edit."],
      ["Generate the style", "Sign in and review the credit estimate before generating."],
      [
        "Review the image",
        "Inspect identity and details, then download or continue in the canvas.",
      ],
    ],
  },
  "zh-CN": {
    cost: [
      "生成需要付费吗？",
      "本地预览免费。AI 生成需要登录并使用 Berryon 点数；提交前会显示费用预估。",
    ],
    files: ["可以使用什么照片？", "上传一张清晰的 JPG、PNG 或 WebP，并确认你拥有照片或编辑许可。"],
    examples: "查看照片的风格变化",
    before: "原始照片",
    after: "AI 风格示意",
    steps: [
      ["上传照片", "选择一张清晰、拥有或获准编辑的照片。"],
      ["生成风格", "登录并在生成前查看点数预估。"],
      ["检查图片", "检查主体与细节，再下载或进入画布继续编辑。"],
    ],
  },
  ja: {
    cost: [
      "生成は無料ですか？",
      "ローカルのプレビューは無料です。AI生成にはログインとBerryonクレジットが必要で、送信前に見積もりが表示されます。",
    ],
    files: [
      "どんな写真を使えますか？",
      "所有または編集許可のある鮮明なJPG、PNG、WebPを1枚アップロードしてください。",
    ],
    examples: "写真の変化を見る",
    before: "元の写真",
    after: "AIスタイル参考例",
    steps: [
      ["写真をアップロード", "所有または編集許可のある鮮明な写真を1枚選びます。"],
      ["スタイルを生成", "ログインし、生成前にクレジットの見積もりを確認します。"],
      ["結果を確認", "被写体と細部を確認し、ダウンロードするかキャンバスで編集します。"],
    ],
  },
  ko: {
    cost: [
      "생성은 무료인가요?",
      "로컬 미리보기는 무료입니다. AI 생성에는 로그인과 Berryon 크레딧이 필요하며 제출 전에 예상 비용이 표시됩니다.",
    ],
    files: [
      "어떤 사진을 사용할 수 있나요?",
      "소유했거나 편집 권한이 있는 선명한 JPG, PNG, WebP 한 장을 업로드하세요.",
    ],
    examples: "사진의 변화를 확인하세요",
    before: "원본 사진",
    after: "AI 스타일 참고 예시",
    steps: [
      ["사진 업로드", "소유했거나 편집 권한이 있는 선명한 사진 한 장을 선택하세요."],
      ["스타일 생성", "로그인하고 생성 전에 예상 크레딧을 확인하세요."],
      ["결과 확인", "피사체와 세부 사항을 확인하고 다운로드하거나 캔버스에서 편집하세요."],
    ],
  },
} satisfies Record<
  MarketingLocale,
  {
    cost: [string, string];
    files: [string, string];
    examples: string;
    before: string;
    after: string;
    steps: [string, string][];
  }
>;

export function getDesignStylePage(
  slug: string,
  locale: MarketingLocale,
): MarketingToolPage | undefined {
  if (!designStyleSlugs.includes(slug as DesignStyleSlug)) return undefined;
  const style = slug as DesignStyleSlug;
  const text = copy[locale][style];
  const common = shared[locale];
  return {
    slug,
    route: `/${slug}`,
    title: text.title,
    description: text.description,
    primaryKeyword: text.title,
    heroMode: "reference-redraw",
    requiresReferenceImage: true,
    promptPresetIds: [
      style === "ai-dreamcore-generator" ? "photo-to-dreamcore" : "photo-to-fauvism",
    ],
    relatedTools: [
      style === "ai-dreamcore-generator" ? "ai-fauvism-generator" : "ai-dreamcore-generator",
      "photo-to-illustration",
      "photo-to-oil-painting",
    ],
    faqs: [text.difference, text.output, common.cost, common.files].map(([question, answer]) => ({
      question,
      answer,
    })),
    seo: {
      title: `${text.title} | Berryon`,
      description: text.description,
      canonicalPath: `/${slug}`,
    },
  };
}

export function getDesignStyleExamples(
  slug: string,
  locale: MarketingLocale,
): ToolPageExampleSection | undefined {
  const page = getDesignStylePage(slug, locale);
  if (!page) return undefined;
  const style = slug as DesignStyleSlug;
  const text = copy[locale][style];
  const common = shared[locale];
  const name = style === "ai-dreamcore-generator" ? "dreamcore" : "fauvism";
  return {
    title: common.examples,
    body: text.exampleNote,
    eyebrow: text.title,
    beforeLabel: common.before,
    afterLabel: common.after,
    examples: [
      {
        title: text.exampleTitle,
        note: text.exampleNote,
        beforeSrc: `/design-tools/${name}-source.webp`,
        afterSrc: `/design-tools/${name}-result.webp`,
        beforeAlt: `${common.before}: ${text.exampleTitle}`,
        afterAlt: `${common.after}: ${text.exampleTitle}`,
        aspectRatio: "3 / 2",
      },
    ],
  };
}

export function getDesignStyleSections(
  slug: string,
  locale: MarketingLocale,
): ToolPageStandardSections | undefined {
  if (!designStyleSlugs.includes(slug as DesignStyleSlug)) return undefined;
  return {
    useCases: [],
    limits: [],
    steps: shared[locale].steps.map(([title, body]) => ({ title, body })),
  };
}
