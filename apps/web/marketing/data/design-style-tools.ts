import { DAILY_GRANT_CREDITS, quoteImageCredits, SIGNUP_BONUS_CREDITS } from "@repo/shared";
import type { MarketingLocale } from "../lib/i18n";
import type { MarketingToolPage } from "./schemas";
import type { ToolPageExampleSection } from "./tool-page-examples";
import type { ToolPageStandardSections } from "./tool-page-standard-sections";

// Same quote the page shows: GPT Image 2.5, 1K, medium, auto, one image.
const dreamcoreImageCredits = quoteImageCredits({
  modelId: "gpt-image-2.5-flare",
  aspectRatio: "auto",
  imageSize: "1K",
  numberOfImages: 1,
  quality: "medium",
}).finalCredits;
const dreamcoreSheetsFromSignup = Math.floor(SIGNUP_BONUS_CREDITS / dreamcoreImageCredits);

function dreamcoreDailyNote(locale: "ja" | "ko") {
  if (locale === "ja") {
    return DAILY_GRANT_CREDITS === 0
      ? "毎日の付与はありません。"
      : `毎日${DAILY_GRANT_CREDITS}クレジットが付きます。`;
  }
  return DAILY_GRANT_CREDITS === 0
    ? "일일 지급은 꺼져 있습니다."
    : `매일 ${DAILY_GRANT_CREDITS}크레딧이 지급됩니다.`;
}

function dreamcoreSignupCoverage(locale: "ja" | "ko") {
  if (locale === "ja") {
    if (dreamcoreSheetsFromSignup < 1) {
      return `新規登録の${SIGNUP_BONUS_CREDITS}クレジットでは、この${dreamcoreImageCredits}クレジットの画像を1枚作れません。`;
    }
    return `${SIGNUP_BONUS_CREDITS}クレジットあれば、この画像を${dreamcoreSheetsFromSignup}枚まで作れます。`;
  }
  if (dreamcoreSheetsFromSignup < 1) {
    return `가입 시 받는 ${SIGNUP_BONUS_CREDITS}크레딧으로는 이 ${dreamcoreImageCredits}크레딧 이미지 한 장을 만들 수 없습니다.`;
  }
  return `${SIGNUP_BONUS_CREDITS}크레딧이면 이 이미지를 ${dreamcoreSheetsFromSignup}장까지 만들 수 있습니다.`;
}

export const designStyleSlugs = [
  "ai-dreamcore-generator",
  "ai-fauvism-generator",
  "ai-christmas-photo",
] as const;
type DesignStyleSlug = (typeof designStyleSlugs)[number];

export function getDesignStyleTryExampleLabel(locale: MarketingLocale) {
  return {
    en: "Try example photo",
    "zh-CN": "试用示例照片",
    ja: "サンプル写真を試す",
    ko: "예시 사진 사용하기",
  }[locale];
}

type FaqPair = [string, string];

type Copy = {
  title: string;
  description: string;
  primaryKeyword?: string;
  seoDescription?: string;
  faqTitle?: string;
  faqBody?: string;
  leadingFaqs?: FaqPair[];
  cost?: FaqPair;
  difference: FaqPair;
  output: FaqPair;
  exampleTitle: string;
  exampleNote: string;
};

const copy: Record<MarketingLocale, Record<DesignStyleSlug, Copy>> = {
  en: {
    "ai-dreamcore-generator": {
      title: "Dreamcore AI Image Generator",
      description:
        "Upload one photo to this dreamcore AI image generator. The subject stays recognizable while the scene and light turn dreamlike.",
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
    "ai-christmas-photo": {
      title: "AI Christmas Photo Generator",
      description:
        "Upload one photo and turn it into a warm Christmas portrait — decorated tree, warm string lights, a snowy window — while keeping the same recognizable face.",
      difference: [
        "Is this a sticker or a filter?",
        "No. The tool rebuilds the scene around the person you uploaded: a decorated tree, warm string lights, and a snowy window, while keeping the same face, pose, and crop. Nothing is pasted on top of the photo.",
      ],
      output: [
        "Will the face stay the same?",
        "The tool aims to preserve identity, pose, and composition, but AI can still change small details. Check faces, hands, glasses, and clothing before you send or print the result.",
      ],
      exampleTitle: "A phone snapshot, remade for the holidays",
      exampleNote:
        "AI style study from the source photo. The scene is rebuilt around the same subject; your result may differ.",
    },
  },
  "zh-CN": {
    "ai-dreamcore-generator": {
      title: "AI 梦核图像生成器",
      description: "上传一张照片，生成梦核风格的图像，并尽量保留可辨认的主体。柔光方向会自动应用。",
      faqTitle: "生成前要确认的问题",
      faqBody: "这些回答只说明源图是否合适、权限是否清楚、结果要检查哪里。",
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
    "ai-christmas-photo": {
      title: "AI 圣诞照片生成器",
      description:
        "上传一张照片，生成有圣诞树、暖色灯串和落雪窗景的节日肖像，尽量保留原本可辨认的面部特征。",
      difference: [
        "这是贴纸或滤镜吗？",
        "不是。工具会围绕你上传的人重新构建场景：装饰好的圣诞树、暖色灯串和落雪的窗户，同时保留同一张脸、姿态和构图，而不是在照片上贴素材。",
      ],
      output: [
        "脸会保持不变吗？",
        "工具会尽量保留人物可辨认的五官、姿态和构图，但 AI 仍可能改变细节。发送或打印前请检查面部、手部、眼镜和服装。",
      ],
      exampleTitle: "一张手机随手拍，变成节日肖像",
      exampleNote:
        "基于展示原图制作的 AI 风格示意。场景围绕同一主体重新构建，主体仍可辨认；你的生成结果可能不同。",
    },
  },
  ja: {
    "ai-dreamcore-generator": {
      title: "ドリームコア画像の作り方",
      primaryKeyword: "ドリームコア画像生成",
      description:
        "写真を1枚アップロードすると、ドリームコア画像をAIで生成できます。被写体を見分けられるまま、夢のような場面へ加工するメーカーです。",
      seoDescription: `ドリームコア画像の作り方は、写真を1枚アップロードしてAIで生成するだけ。被写体を保ったまま夢の場面へ加工します。1枚${dreamcoreImageCredits}クレジット。新規登録で永続クレジット${SIGNUP_BONUS_CREDITS}。`,
      faqTitle: "作る前に確認すること",
      faqBody: "写真の形式、iPhoneからの加工、クレジット、仕上がりの確認だけをまとめます。",
      leadingFaqs: [
        [
          "ドリームコア画像の作り方は？",
          "写真を1枚アップロードし、ログインして生成します。仕上がりを見てから、ダウンロードするかキャンバスで編集を続けます。スタイルは自動で付くので、プロンプトは要りません。できるのは画像1枚で、動画にはなりません。",
        ],
        [
          "iPhoneの写真でもドリームコア加工できますか？",
          "iPhoneのブラウザでこのページを開けます。アプリは要りません。使えるのはJPG、PNG、WebPで、1枚20MBまでです。HEICファイルそのものはアップロードできません。",
        ],
      ],
      cost: [
        "ドリームコア画像の生成はいくらかかりますか？",
        `1枚につき${dreamcoreImageCredits}クレジットです。新規登録では永続クレジット${SIGNUP_BONUS_CREDITS}が一度だけ付きます。${dreamcoreDailyNote("ja")}${dreamcoreSignupCoverage("ja")}送信前にページの見積もりを確認できます。写真のプレビューだけではクレジットを使いません。`,
      ],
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
    "ai-christmas-photo": {
      title: "AI クリスマスフォト生成",
      description:
        "写真を1枚アップロードすると、飾られたツリー、暖かなライト、雪の窓があるクリスマス肖像に加工します。顔立ちは見分けられるまま、プロンプトは要りません。",
      difference: [
        "ステッカーやフィルターですか？",
        "いいえ。アップロードした人物を中心に、飾られたツリー、暖かなライト、雪の窓がある場面を作り直します。写真の上に素材を貼るのではなく、同じ顔、ポーズ、構図を保ちます。",
      ],
      output: [
        "顔はそのまま残りますか？",
        "本人と分かる顔立ち、ポーズ、構図を保つことを目指しますが、細部が変わる場合があります。送信や印刷の前に顔、手、眼鏡、服装を確認してください。",
      ],
      exampleTitle: "スマホの一枚を、祝日の肖像に",
      exampleNote:
        "表示した元写真から作成したAIスタイルの参考例です。同じ被写体を中心に場面を作り直しています。実際の結果は異なる場合があります。",
    },
  },
  ko: {
    "ai-dreamcore-generator": {
      title: "드림코어 캐릭터 만들기",
      primaryKeyword: "드림코어 캐릭터",
      description:
        "사진 한 장이나 캐릭터 그림, 인물 사진을 올리면 드림코어 이미지가 됩니다. 모습은 알아볼 수 있게 남기고, 처음부터 캐릭터를 만들지는 않습니다.",
      seoDescription: `드림코어 캐릭터 만들기 사이트입니다. 사진이나 캐릭터 그림을 올리면 드림코어 이미지가 되고, 새 캐릭터를 처음부터 만들지는 않습니다. 한 장 ${dreamcoreImageCredits}크레딧, 가입 시 영구 크레딧 ${SIGNUP_BONUS_CREDITS}.`,
      faqTitle: "만들기 전에 확인할 점",
      faqBody: "올리는 이미지, 캐릭터를 다루는 방식, 크레딧만 정리합니다.",
      leadingFaqs: [
        [
          "드림코어는 어떻게 만드나요?",
          "캐릭터 그림이나 사진 한 장을 올리고, 로그인한 뒤 생성하세요. 결과를 확인한 다음 다운로드하거나 캔버스에서 이어서 편집합니다. 스타일은 자동으로 적용됩니다. 이 페이지는 이미지를 만들며, 영상은 만들지 않습니다.",
        ],
        [
          "드림코어 캐릭터를 만들 수 있나요?",
          "빈 화면에서 캐릭터를 새로 만들지는 않습니다. 가진 캐릭터 아트나 인물 사진을 올리면, 알아볼 수 있는 모습을 유지한 채 드림코어 장면으로 바꿉니다.",
        ],
      ],
      cost: [
        "드림코어 이미지 한 장은 얼마인가요?",
        `한 장에 ${dreamcoreImageCredits}크레딧입니다. 새 계정은 영구 크레딧 ${SIGNUP_BONUS_CREDITS}을 한 번 받습니다. ${dreamcoreDailyNote("ko")} ${dreamcoreSignupCoverage("ko")} 제출 전에 예상 크레딧이 표시되고, 사진 미리보기만으로는 크레딧을 쓰지 않습니다.`,
      ],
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
    "ai-christmas-photo": {
      title: "AI 크리스마스 사진 생성기",
      description:
        "사진 한 장을 올리면 장식한 트리, 따뜻한 조명, 눈 내린 창가가 있는 크리스마스 인물 사진으로 바꿉니다. 알아볼 수 있는 얼굴은 유지하며 프롬프트는 필요 없어요.",
      difference: [
        "스티커나 필터인가요?",
        "아니요. 업로드한 인물을 중심으로 장식한 트리, 따뜻한 조명, 눈 내린 창가 장면을 다시 만듭니다. 사진 위에 소재를 붙이는 방식이 아니라 같은 얼굴, 자세, 구도를 유지합니다.",
      ],
      output: [
        "얼굴이 그대로 유지되나요?",
        "본인임을 알아볼 수 있는 얼굴, 자세, 구도를 유지하려 하지만 작은 부분은 달라질 수 있어요. 보내거나 인쇄하기 전에 얼굴, 손, 안경, 옷을 확인하세요.",
      ],
      exampleTitle: "휴대폰 스냅 한 장, 연말 인물 사진으로",
      exampleNote:
        "표시된 원본 사진으로 만든 AI 스타일 참고 예시입니다. 같은 피사체를 중심으로 장면을 다시 만들며 실제 결과는 다를 수 있어요.",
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

const designStylePromptSlugs: Record<DesignStyleSlug, string> = {
  "ai-dreamcore-generator": "photo-to-dreamcore",
  "ai-fauvism-generator": "photo-to-fauvism",
  "ai-christmas-photo": "photo-to-christmas",
};

const designStyleRelatedTools: Record<DesignStyleSlug, string[]> = {
  "ai-dreamcore-generator": [
    "ai-fauvism-generator",
    "photo-to-illustration",
    "photo-to-oil-painting",
  ],
  "ai-fauvism-generator": [
    "ai-dreamcore-generator",
    "photo-to-illustration",
    "photo-to-oil-painting",
  ],
  "ai-christmas-photo": ["ai-dreamcore-generator", "ai-fauvism-generator", "photo-to-illustration"],
};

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
    primaryKeyword: text.primaryKeyword ?? text.title,
    ...(text.faqTitle ? { faqTitle: text.faqTitle } : {}),
    ...(text.faqBody ? { faqBody: text.faqBody } : {}),
    heroMode: "reference-redraw",
    requiresReferenceImage: true,
    promptPresetIds: [designStylePromptSlugs[style]],
    relatedTools: designStyleRelatedTools[style],
    faqs: [
      ...(text.leadingFaqs ?? []),
      text.difference,
      text.output,
      text.cost ?? common.cost,
      common.files,
    ].map(([question, answer]) => ({
      question,
      answer,
    })),
    seo: {
      title: `${text.title} | Berryon`,
      description: text.seoDescription ?? text.description,
      canonicalPath: `/${slug}`,
    },
  };
}

const designStyleExampleFiles: Record<DesignStyleSlug, readonly (readonly [string, string])[]> = {
  "ai-dreamcore-generator": [
    ["dreamcore-source.webp", "dreamcore-result.webp"],
    ["dreamcore-pool-source.webp", "dreamcore-pool-result.webp"],
    ["dreamcore-hallway-source.webp", "dreamcore-hallway-result.webp"],
    ["dreamcore-corridor-source.webp", "dreamcore-corridor-result.webp"],
    ["dreamcore-playground-source.webp", "dreamcore-playground-result.webp"],
    ["dreamcore-residential-source.webp", "dreamcore-residential-result.webp"],
  ],
  "ai-fauvism-generator": [["fauvism-source.webp", "fauvism-result.webp"]],
  "ai-christmas-photo": [
    ["christmas-source.webp", "christmas-result.webp"],
    ["christmas-pet-source.webp", "christmas-pet-result.webp"],
  ],
};

/** Extra nostalgic pairs after the original lily study. */
const dreamcoreExtraScenes: Record<MarketingLocale, { title: string; note: string }[]> = {
  en: [
    {
      title: "The pool you swam in at seven",
      note: "Chlorine blue turns milky, the slides keep their shape, and the overgrowth blooms into a soft haze.",
    },
    {
      title: "A hallway with no exit",
      note: "Carpet, sconces and ceiling lights stay while the far end dissolves into warm light.",
    },
    {
      title: "A corridor you almost remember",
      note: "The blue glass, rails, and vanishing point stay in place while fluorescent light turns into a soft, pearlescent haze.",
    },
    {
      title: "The playground after everyone left",
      note: "Swings, sand, and the apartment blocks remain readable as bright daylight softens into a hazy childhood afternoon.",
    },
    {
      title: "A tiled balcony from an old summer",
      note: "Window cages, laundry, and the blue stripe stay recognizable while the facade becomes a half-remembered afternoon.",
    },
  ],
  "zh-CN": [
    {
      title: "七岁那年的泳池",
      note: "池水的蓝变得奶白，滑梯的轮廓仍在，杂草化成柔和的光雾。",
    },
    {
      title: "走不到头的走廊",
      note: "地毯、壁灯和顶灯都还在，尽头融进暖光。",
    },
    {
      title: "几乎还记得的走廊",
      note: "蓝色玻璃、栏杆和消失点仍在原处，日光灯变成柔和的珠光薄雾。",
    },
    {
      title: "人都走了以后的游乐场",
      note: "秋千、沙地和住宅楼仍可辨认，明亮的白天化成朦胧的童年午后。",
    },
    {
      title: "旧夏天里的瓷砖阳台",
      note: "窗栏、晾晒的衣物和蓝色条纹仍认得出来，楼面变成一段记不清的午后。",
    },
  ],
  ja: [
    {
      title: "七歳の夏のプール",
      note: "塩素の青は乳白色になり、滑り台の形は残り、草むらは柔らかな光の霞になります。",
    },
    {
      title: "出口のない廊下",
      note: "絨毯、壁灯、天井の灯りはそのまま、奥は暖かな光に溶けます。",
    },
    {
      title: "ほとんど覚えている廊下",
      note: "青いガラス、手すり、消失点はそのままに、蛍光灯が柔らかな真珠色の霞になります。",
    },
    {
      title: "みんなが帰ったあとの遊び場",
      note: "ブランコ、砂場、集合住宅は読み取れたまま、明るい昼がぼんやりした子どもの午後になります。",
    },
    {
      title: "昔の夏のタイルのベランダ",
      note: "窓の柵、干した洗濯物、青い線は見分けられたまま、外壁が半分しか思い出せない午後になります。",
    },
  ],
  ko: [
    {
      title: "일곱 살 여름의 수영장",
      note: "염소 냄새의 파랑은 우윳빛이 되고, 미끄럼틀은 형태를 지키며 풀숲은 부드러운 빛 안개가 됩니다.",
    },
    {
      title: "끝나지 않는 복도",
      note: "카펫과 벽등, 천장 조명은 그대로이고 끝은 따뜻한 빛으로 사라집니다.",
    },
    {
      title: "거의 기억나는 복도",
      note: "파란 유리와 난간, 소실점은 그대로 두고 형광등이 부드러운 진주빛 안개가 됩니다.",
    },
    {
      title: "모두 돌아간 뒤의 놀이터",
      note: "그네와 모래, 아파트는 알아볼 수 있고, 밝은 낮은 흐린 어린 시절의 오후가 됩니다.",
    },
    {
      title: "오래된 여름의 타일 베란다",
      note: "창문 난간과 널어 둔 빨래, 파란 줄은 그대로 읽히고 외벽은 희미하게 남는 오후가 됩니다.",
    },
  ],
};

/** Two Christmas pairs: a portrait and a pet snapshot. */
const christmasExampleScenes: Record<MarketingLocale, { title: string; note: string }[]> = {
  en: [
    {
      title: "A casual selfie, remade as a Christmas portrait",
      note: "The same face and pose stay in place while the room gains a tree, warm string lights, and a snowy window.",
    },
    {
      title: "A pet snapshot in front of the tree",
      note: "The dog keeps its markings and pose as the scene becomes a warm Christmas interior.",
    },
  ],
  "zh-CN": [
    {
      title: "随手自拍，变成圣诞肖像",
      note: "同一张脸和姿态保持不变，房间加上圣诞树、暖色灯串和落雪的窗。",
    },
    {
      title: "宠物随手拍，移到圣诞树前",
      note: "狗的花色与姿态保持不变，场景变成温暖的圣诞室内。",
    },
  ],
  ja: [
    {
      title: "何気ない自撮りを、クリスマスの肖像に",
      note: "同じ顔とポーズのまま、部屋にツリー、暖かなライト、雪の窓が加わります。",
    },
    {
      title: "ツリーの前のペット写真",
      note: "犬の毛柄とポーズを保ちながら、場面が温かなクリスマスの室内になります。",
    },
  ],
  ko: [
    {
      title: "무심코 찍은 셀피, 크리스마스 초상으로",
      note: "같은 얼굴과 자세는 그대로 두고 방에 트리, 따뜻한 조명, 눈 내린 창가를 더합니다.",
    },
    {
      title: "트리 앞의 반려동물 스냅",
      note: "강아지의 무늬와 자세는 유지한 채 장면이 따뜻한 크리스마스 실내로 바뀝니다.",
    },
  ],
};

function exampleScenesForStyle(
  style: DesignStyleSlug,
  text: Copy,
  locale: MarketingLocale,
): { title: string; note: string }[] {
  const own = { title: text.exampleTitle, note: text.exampleNote };
  if (style === "ai-dreamcore-generator") return [own, ...dreamcoreExtraScenes[locale]];
  if (style === "ai-christmas-photo") return [...christmasExampleScenes[locale]];
  return [own];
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
  const scenes = exampleScenesForStyle(style, text, locale);
  const files = designStyleExampleFiles[style];
  return {
    title: common.examples,
    body: text.exampleNote,
    eyebrow: text.title,
    beforeLabel: common.before,
    afterLabel: common.after,
    examples: scenes.map((scene, index) => {
      const pair = files[index];
      if (!pair) throw new Error(`Missing design-style example file at ${index}`);
      const [beforeFile, afterFile] = pair;
      return {
        title: scene.title,
        note: scene.note,
        beforeSrc: `/design-tools/${beforeFile}`,
        afterSrc: `/design-tools/${afterFile}`,
        beforeAlt: `${common.before}: ${scene.title}`,
        afterAlt: `${common.after}: ${scene.title}`,
        aspectRatio: "3 / 2",
      };
    }),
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
