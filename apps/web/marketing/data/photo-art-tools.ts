import type { MarketingLocale } from "../lib/i18n";
import type { MarketingToolPage } from "./schemas";
import type { ToolPageExampleSection } from "./tool-page-examples";
import type { ToolPageStandardSections } from "./tool-page-standard-sections";

export const photoArtSlugs = ["photo-to-illustration", "photo-to-oil-painting"] as const;
type PhotoArtSlug = (typeof photoArtSlugs)[number];

type ArtCopy = {
  title: string;
  description: string;
  difference: [string, string];
  output: [string, string];
  examples: [string, string][];
};

const copy: Record<MarketingLocale, Record<PhotoArtSlug, ArtCopy>> = {
  en: {
    "photo-to-illustration": {
      title: "Photo to Illustration",
      description:
        "Turn a photo into a hand-painted storybook illustration: soft gouache shapes, colored-pencil details, and paper texture. Upload your photo to begin.",
      difference: [
        "How is this different from photo to cartoon?",
        "This tool uses a painted editorial and storybook look, not anime faces, comic outlines, or clay characters. The source composition guides the result; small details can change.",
      ],
      output: [
        "Will I get an editable vector illustration?",
        "No. The result is a raster image, not SVG, paths, or separate paint layers. Download it or continue editing it in Berryon's canvas.",
      ],
      examples: [
        [
          "Travel, redrawn",
          "Keep the windblown dress and mountain silhouette; trade photographic detail for painted color shapes.",
        ],
        [
          "An illustrated still life",
          "A striped bowl and yellow lemons become a compact editorial illustration with visible pencil marks.",
        ],
        [
          "A familiar expression",
          "Keep the cat's expression and surroundings recognizable while simplifying fur and fabric into brushwork.",
        ],
        [
          "Mountains in color",
          "Turn the lake and mountain silhouettes into layered gouache shapes and pencil contours.",
        ],
      ],
    },
    "photo-to-oil-painting": {
      title: "Photo to Oil Painting",
      description:
        "Turn a photo into a digital oil painting with visible brushstrokes, rich pigments, and canvas texture. Upload a portrait, pet, or still life—no physical painting is shipped.",
      difference: [
        "Is this a commissioned oil painting?",
        "No. Berryon generates a digital image with an oil-painted appearance. It is not a hand-painted physical canvas, printing service, or delivery service.",
      ],
      output: [
        "Can I print the result?",
        "You can download the image and arrange printing yourself. Check pixel dimensions, faces, and brush detail at your intended print size; a generated image is not automatically print-ready.",
      ],
      examples: [
        [
          "Wool, light, and brushwork",
          "A lamb's face remains the focal point while wool and grass become directional strokes of paint.",
        ],
        [
          "A painted coastal portrait",
          "Translate leather, flowing fabric, and beach stones into distinct painted textures without changing the pose.",
        ],
        [
          "Window-light still life",
          "Tulips, glass, and wicker show how brushwork can describe different materials in one scene.",
        ],
      ],
    },
  },
  "zh-CN": {
    "photo-to-illustration": {
      title: "照片转插画",
      description:
        "把照片画成手绘故事书插画：柔和的水粉色块、彩铅细节和纸张纹理。上传照片即可开始，无需填写提示词。",
      difference: [
        "这和照片转卡通有什么区别？",
        "这里采用手绘编辑插画与故事书画风，不是动漫脸、漫画墨线或黏土角色。结果以原图构图为参考，细节可能发生变化。",
      ],
      output: [
        "会得到可编辑的矢量插画吗？",
        "不会。生成结果是位图，不是 SVG、矢量路径或独立绘画图层。你可以下载，也可以进入 Berryon 画布继续编辑。",
      ],
      examples: [
        ["把旅行画成一页故事", "保留随风扬起的裙摆与山体轮廓，用手绘色块重新表达照片细节。"],
        ["静物也能成为插画", "条纹碗与黄色柠檬，变成带彩铅笔触的编辑插画。"],
        ["还是那个熟悉的表情", "保留猫的表情与环境，把毛发与织物简化成画笔痕迹。"],
        ["把山色画进纸上", "用层叠的水粉色块和彩铅轮廓，重新表达湖面与群山。"],
      ],
    },
    "photo-to-oil-painting": {
      title: "照片转油画",
      description:
        "把照片转成有笔触、浓郁颜料和画布质感的数字油画。支持人像、宠物和静物，生成的是图片，不寄送实体油画。",
      difference: [
        "这是人工定制的实体油画吗？",
        "不是。Berryon 生成具有油画外观的数字图片，不提供人工手绘、实体画布、印刷或配送服务。",
      ],
      output: [
        "生成结果可以打印吗？",
        "可以下载后自行安排打印。请按预期打印尺寸检查像素、面部与笔触细节；生成图片不等于已经达到印刷要求。",
      ],
      examples: [
        ["羊毛、光线与笔触", "保留小羊的面部焦点，用有方向的笔触表现羊毛和草地。"],
        ["海边的人像油画", "在保留姿势的同时，用不同笔触区分皮革、轻薄裙摆和海滩卵石。"],
        ["窗边的静物", "同一画面中的郁金香、玻璃与藤编，让你看清不同材质的油画表达。"],
      ],
    },
  },
  ja: {
    "photo-to-illustration": {
      title: "写真をイラストに変換",
      description:
        "写真を、柔らかなガッシュの色面、色鉛筆の線、紙の質感を持つ絵本風イラストに。写真をアップロードするだけで始められます。",
      difference: [
        "カートゥーン変換との違いは？",
        "アニメ顔、コミックの輪郭線、クレイ人形ではなく、手描きの絵本・エディトリアル表現です。元の構図を参考にしますが、細部は変わる場合があります。",
      ],
      output: [
        "編集可能なベクター画像ですか？",
        "いいえ。出力はラスター画像で、SVG、パス、独立した描画レイヤーではありません。ダウンロードするか、Berryonのキャンバスで編集を続けられます。",
      ],
      examples: [
        [
          "旅を絵本の一場面に",
          "風に揺れるドレスと山の輪郭を残し、写真の細部を絵の色面に置き換えます。",
        ],
        ["静物をイラストに", "縞模様の器とレモンを、色鉛筆の跡が見えるイラストに。"],
        ["おなじみの表情", "猫の表情と周囲を残しながら、毛並みと布地を筆のタッチで表現します。"],
        ["山並みを色面に", "湖と山の輪郭を、重ねたガッシュの色面と色鉛筆の線で表現します。"],
      ],
    },
    "photo-to-oil-painting": {
      title: "写真を油絵に変換",
      description:
        "筆のタッチ、豊かな顔料、キャンバスの質感を持つデジタル油絵に変換。人物、ペット、静物に対応します。現物の絵画は発送しません。",
      difference: [
        "手描きの油絵を注文できますか？",
        "いいえ。油絵のようなデジタル画像を生成します。手描きの現物、印刷、配送サービスではありません。",
      ],
      output: [
        "印刷できますか？",
        "ダウンロードしてご自身で印刷を手配できます。印刷サイズに合わせて画素数、顔、筆の細部を確認してください。生成だけで印刷品質が保証されるわけではありません。",
      ],
      examples: [
        ["羊毛と光と筆の跡", "子羊の顔を中心に、羊毛と草を方向のある筆のタッチで表現。"],
        ["海辺の肖像画", "ポーズを保ちながら、革、柔らかな布、海岸の石を異なる筆使いに。"],
        ["窓辺の静物", "チューリップ、ガラス、籐のかごで、素材ごとの油彩表現を確認できます。"],
      ],
    },
  },
  ko: {
    "photo-to-illustration": {
      title: "사진을 일러스트로 변환",
      description:
        "사진을 부드러운 과슈 색면, 색연필 디테일, 종이 질감의 동화책 일러스트로 바꿔보세요. 사진을 업로드하면 시작할 수 있어요.",
      difference: [
        "카툰 변환과 무엇이 다른가요?",
        "애니메이션 얼굴, 만화 윤곽선, 클레이 캐릭터 대신 손으로 그린 동화책과 에디토리얼 표현을 사용합니다. 원본 구도를 참고하지만 세부 요소는 달라질 수 있어요.",
      ],
      output: [
        "편집 가능한 벡터 이미지인가요?",
        "아니요. 결과는 SVG나 경로, 개별 페인트 레이어가 아닌 래스터 이미지입니다. 다운로드하거나 Berryon 캔버스에서 계속 편집할 수 있어요.",
      ],
      examples: [
        [
          "여행을 그림으로",
          "바람에 날리는 드레스와 산의 윤곽을 유지하고 사진 디테일을 색면으로 바꿔요.",
        ],
        ["일러스트 정물화", "줄무늬 그릇과 노란 레몬을 색연필 자국이 보이는 그림으로 만들어요."],
        [
          "익숙한 표정 그대로",
          "고양이의 표정과 주변을 유지하며 털과 천을 붓의 흔적으로 단순화해요.",
        ],
        ["색으로 그린 산", "호수와 산의 윤곽을 겹겹의 과슈 색면과 색연필 선으로 바꿔요."],
      ],
    },
    "photo-to-oil-painting": {
      title: "사진을 유화로 변환",
      description:
        "사진을 붓 자국, 풍부한 물감, 캔버스 질감의 디지털 유화로 바꿔보세요. 인물, 반려동물, 정물에 사용할 수 있으며 실물 그림은 배송하지 않습니다.",
      difference: [
        "직접 그린 실물 유화를 주문하는 건가요?",
        "아니요. 유화처럼 보이는 디지털 이미지를 생성합니다. 수작업 그림, 실물 캔버스, 인쇄나 배송 서비스가 아닙니다.",
      ],
      output: [
        "결과를 인쇄할 수 있나요?",
        "다운로드 후 직접 인쇄를 맡길 수 있어요. 원하는 인쇄 크기에 맞춰 픽셀 수, 얼굴과 붓 디테일을 확인하세요. 생성만으로 인쇄 품질이 보장되지는 않습니다.",
      ],
      examples: [
        [
          "양털과 빛, 붓 자국",
          "아기 양의 얼굴을 중심으로 양털과 풀을 방향성 있는 붓 자국으로 표현해요.",
        ],
        [
          "해변의 유화 초상",
          "자세를 유지하면서 가죽, 얇은 치맛자락, 해변 돌을 다른 붓질로 표현해요.",
        ],
        [
          "창가의 정물",
          "튤립, 유리, 바구니를 통해 한 장면 속 다양한 재질의 유화 표현을 확인하세요.",
        ],
      ],
    },
  },
};

const shared = {
  en: {
    before: "Original photo",
    after: "AI style study",
    examples: "See the transformation",
    eyebrow: "PHOTO → PAINTED IMAGE",
    note: "These AI-generated style studies use the source photos shown here. They illustrate the intended treatment, not guaranteed Berryon outputs; your result will vary.",
    upload: [
      "Upload one photo",
      "Use a JPG, PNG, or WebP you own or have permission to edit. A clear subject and readable lighting work best.",
    ],
    generate: [
      "Generate the artwork",
      "Sign in, review the credit estimate, and generate. The style is applied automatically; there is no preset menu or prompt to write.",
    ],
    review: [
      "Review and continue",
      "Check identity, composition, and small details. Download the result or continue editing in the canvas.",
    ],
    cost: [
      "Is this photo converter free?",
      "Local file preview is free. AI generation requires sign-in and Berryon credits; the estimated cost is shown before you generate.",
    ],
    identity: [
      "Will every detail stay unchanged?",
      "No. AI redraws the image, so faces, lettering, textures, and small objects can change. Inspect the result before using it.",
    ],
    files: [
      "Which photos should I upload?",
      "Use one clear JPG, PNG, or WebP that you own or have permission to edit. Portraits, pets, landscapes, and still lifes are useful starting points.",
    ],
  },
  "zh-CN": {
    before: "原始照片",
    after: "AI 风格示意",
    examples: "先看照片如何变化",
    eyebrow: "照片 → 手绘画面",
    note: "这些 AI 风格示意由展示的原图生成，用于说明预期画风，不是 Berryon 输出效果的保证；你的生成结果会有所不同。",
    upload: [
      "上传一张照片",
      "使用你拥有或获准编辑的 JPG、PNG 或 WebP，主体与光线清晰的照片更合适。",
    ],
    generate: [
      "生成画作",
      "登录并查看预计积分后生成。系统自动应用画风，无需选择预设或填写提示词。",
    ],
    review: ["检查并继续编辑", "检查身份特征、构图与细节，再下载结果或进入画布继续编辑。"],
    cost: [
      "照片转换是免费的吗？",
      "本地选图预览免费。AI 生成需要登录并消耗 Berryon 积分，开始前会显示预计费用。",
    ],
    identity: [
      "所有细节都会保持不变吗？",
      "不会。AI 会重绘图片，面部、文字、纹理和小物件可能改变。使用前请检查结果。",
    ],
    files: [
      "适合上传什么照片？",
      "上传一张清晰且拥有编辑权限的 JPG、PNG 或 WebP。人像、宠物、风景和静物都可以尝试。",
    ],
  },
  ja: {
    before: "元の写真",
    after: "AI表現サンプル",
    examples: "写真の変化を確認",
    eyebrow: "写真 → 絵画表現",
    note: "表示した元写真から生成したAI表現サンプルです。画風の方向を示すもので、Berryonでの出力を保証するものではありません。",
    upload: [
      "写真を1枚アップロード",
      "所有または編集許可のあるJPG、PNG、WebPを使用します。被写体と光が明瞭な写真がおすすめです。",
    ],
    generate: [
      "作品を生成",
      "ログインし、必要なクレジットを確認して生成します。画風は自動適用され、プリセットやプロンプトの入力は不要です。",
    ],
    review: [
      "確認して編集を続ける",
      "人物の特徴、構図、細部を確認し、ダウンロードするかキャンバスで編集を続けます。",
    ],
    cost: [
      "変換は無料ですか？",
      "ローカルでの写真プレビューは無料です。AI生成にはログインとBerryonクレジットが必要で、生成前に見積もりが表示されます。",
    ],
    identity: [
      "すべての細部が保持されますか？",
      "いいえ。AIが描き直すため、顔、文字、質感、小さな物体は変わる場合があります。使用前に確認してください。",
    ],
    files: [
      "どんな写真を使えますか？",
      "編集権限のある鮮明なJPG、PNG、WebPを1枚使用します。人物、ペット、風景、静物を試せます。",
    ],
  },
  ko: {
    before: "원본 사진",
    after: "AI 스타일 예시",
    examples: "사진의 변화를 확인하세요",
    eyebrow: "사진 → 손으로 그린 이미지",
    note: "표시된 원본 사진으로 만든 AI 스타일 예시입니다. 의도한 화풍을 보여주며 Berryon의 실제 출력 결과를 보장하지 않습니다.",
    upload: [
      "사진 한 장 업로드",
      "소유했거나 편집 권한이 있는 JPG, PNG, WebP를 사용하세요. 피사체와 빛이 선명한 사진이 좋아요.",
    ],
    generate: [
      "작품 생성",
      "로그인하고 예상 크레딧을 확인한 후 생성하세요. 화풍이 자동 적용되므로 프리셋이나 프롬프트 입력이 필요 없어요.",
    ],
    review: [
      "확인 후 계속 편집",
      "인물의 특징, 구도와 세부 요소를 확인하고 다운로드하거나 캔버스에서 편집을 계속하세요.",
    ],
    cost: [
      "사진 변환은 무료인가요?",
      "로컬 사진 미리보기는 무료입니다. AI 생성은 로그인과 Berryon 크레딧이 필요하며 생성 전에 예상 비용이 표시됩니다.",
    ],
    identity: [
      "모든 디테일이 그대로 유지되나요?",
      "아니요. AI가 다시 그리므로 얼굴, 글자, 질감과 작은 사물이 바뀔 수 있어요. 사용 전에 결과를 확인하세요.",
    ],
    files: [
      "어떤 사진을 업로드하면 되나요?",
      "편집 권한이 있는 선명한 JPG, PNG, WebP 한 장을 사용하세요. 인물, 반려동물, 풍경과 정물로 시작할 수 있어요.",
    ],
  },
} satisfies Record<
  MarketingLocale,
  {
    before: string;
    after: string;
    examples: string;
    eyebrow: string;
    note: string;
    upload: [string, string];
    generate: [string, string];
    review: [string, string];
    cost: [string, string];
    identity: [string, string];
    files: [string, string];
  }
>;

const sources = {
  "photo-to-illustration": [
    "/style-collection/anime-before.webp",
    "/style-collection/vintage-before.webp",
    "/style-collection/scribble-before.webp",
    "/cut-paper-collage/alpine-original.webp",
  ],
  "photo-to-oil-painting": [
    "/style-collection/clay-before.webp",
    "/cut-paper-collage/coast-original.webp",
    "/style-collection/collage-before.webp",
  ],
};
const exampleRatios = {
  "photo-to-illustration": ["3 / 2", "4 / 3", "3 / 4", "3 / 2"],
  "photo-to-oil-painting": ["3 / 2", "2 / 3", "3 / 2"],
};

export function getPhotoArtPage(
  slug: string,
  locale: MarketingLocale,
): MarketingToolPage | undefined {
  if (!photoArtSlugs.includes(slug as PhotoArtSlug)) return undefined;
  const key = slug as PhotoArtSlug;
  const text = copy[locale][key];
  const common = shared[locale];
  return {
    slug,
    route: `/${slug}`,
    title: text.title,
    description: text.description,
    primaryKeyword: text.title,
    heroMode: "reference-redraw",
    requiresReferenceImage: true,
    promptPresetIds: [slug],
    relatedTools: [
      ...photoArtSlugs.filter((other) => other !== slug),
      "photo-to-cartoon",
      "ai-image-upscaler",
    ],
    faqs: [text.difference, text.output, common.cost, common.identity, common.files].map(
      ([question, answer]) => ({ question, answer }),
    ),
    seo: {
      title: `${text.title} | Berryon`,
      description: text.description,
      canonicalPath: `/${slug}`,
    },
  };
}

export function getPhotoArtExamples(
  slug: string,
  locale: MarketingLocale,
): ToolPageExampleSection | undefined {
  const page = getPhotoArtPage(slug, locale);
  if (!page) return undefined;
  const key = slug as PhotoArtSlug;
  const common = shared[locale];
  return {
    title: common.examples,
    body: common.note,
    eyebrow: common.eyebrow,
    beforeLabel: common.before,
    afterLabel: common.after,
    examples: copy[locale][key].examples.map(([title, note], index) => ({
      title,
      note,
      beforeSrc: sources[key][index],
      afterSrc: `/${slug}/example-${index + 1}.webp`,
      aspectRatio: exampleRatios[key][index],
      beforeAlt: `${common.before}: ${title}`,
      afterAlt: `${common.after}: ${title}`,
    })),
  };
}

export function getPhotoArtSections(
  slug: string,
  locale: MarketingLocale,
): ToolPageStandardSections | undefined {
  const page = getPhotoArtPage(slug, locale);
  if (!page) return undefined;
  const common = shared[locale];
  const items = (pairs: [string, string][]) => pairs.map(([title, body]) => ({ title, body }));
  return {
    useCases: [],
    steps: items([common.upload, common.generate, common.review]),
    limits: [],
  };
}
