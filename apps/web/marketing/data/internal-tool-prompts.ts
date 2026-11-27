import { MARKETING_LOCALES, type MarketingLocale } from "../lib/i18n";
import { bigHeadPhotoSlug, getBigHeadPhotoPreset } from "./big-head-photo";
import { designStyleSlugs } from "./design-style-tools";
import { futureArtSlug, getFutureArtPreset } from "./future-art";
import { photoArtSlugs } from "./photo-art-tools";
import { getRetroPosterPreset, retroPosterSlug } from "./retro-geometric-poster";
import { type MarketingPrompt, promptSchema } from "./schemas";

const ageFilterPromptCopy: Record<
  MarketingLocale,
  Pick<MarketingPrompt, "title" | "description" | "prompt">
> = {
  en: {
    title: "Describe the age change",
    description: "Edit the instruction freely to choose a younger or older adult appearance.",
    prompt:
      "Make this adult look about 60 years old. Keep the same recognizable person, expression, pose, clothes, framing, and background; change only natural age-related facial details and hair.",
  },
  "zh-CN": {
    title: "描述年龄变化",
    description: "自由修改下方文字，选择成年人更年轻或年长的样子。",
    prompt:
      "让这位成年人看起来约 60 岁。保留同一个人可辨认的五官、表情、姿势、衣服、构图和背景；只自然改变与年龄有关的面部细节和头发。",
  },
  ja: {
    title: "年齢の変化を記述",
    description: "下の文を自由に編集し、大人を若くまたは年上に見せる方向を指定できます。",
    prompt:
      "この大人を約60歳に見せてください。同一人物と分かる顔立ち、表情、姿勢、服、構図、背景を保ち、年齢に伴う顔の細部と髪だけを自然に変えてください。",
  },
  ko: {
    title: "나이 변화 설명",
    description: "아래 문구를 자유롭게 수정해 더 젊거나 나이 든 성인의 모습을 지정하세요.",
    prompt:
      "이 성인이 약 60세처럼 보이게 해 주세요. 알아볼 수 있는 얼굴, 표정, 자세, 옷, 구도, 배경은 유지하고 나이와 관련된 얼굴 세부와 머리카락만 자연스럽게 바꿔 주세요.",
  },
};

const baldFilterPromptCopy: Record<
  MarketingLocale,
  Pick<MarketingPrompt, "title" | "description" | "prompt">
> = {
  en: {
    title: "Preview a bald look",
    description: "Edit the instruction to choose a smooth bald head or a very short stubble.",
    prompt:
      "Remove all scalp hair and show a natural bald head. Keep the same recognizable adult, face, expression, pose, clothes, framing, lighting, and background; change only the hair on the scalp. Do not add text, logos, tattoos, jewelry, or glasses. Photorealistic, same camera angle, natural skin texture, no beautification.",
  },
  "zh-CN": {
    title: "预览光头造型",
    description: "修改下方文字，选择光滑光头或极短发茬。",
    prompt:
      "去掉这位成年人头皮上的全部头发，呈现自然的光头。保留同一个人可辨认的五官、表情、姿势、衣服、构图、光线和背景；只改变头皮上的头发。不要添加文字、logo、纹身、首饰或眼镜。写实摄影，保持同一机位和自然皮肤质感，不要美化。",
  },
  ja: {
    title: "ボウズのプレビュー",
    description: "下の文を編集し、滑らかなボウズまたはごく短い刈り込みを指定できます。",
    prompt:
      "この大人の頭皮の髪をすべて取り除き、自然なボウズにしてください。同一人物と分かる顔立ち、表情、姿勢、服、構図、光、背景を保ち、頭皮の髪だけを変えてください。文字、ロゴ、入れ墨、装飾品、眼鏡を追加しないでください。写実的な写真、同じカメラ角度、自然な肌の質感、美化なし。",
  },
  ko: {
    title: "대머리 미리보기",
    description: "아래 문구를 수정해 매끈한 대머리 또는 아주 짧은 잔머리를 선택하세요.",
    prompt:
      "이 성인의 두피 머리카락을 모두 제거하고 자연스러운 대머리로 보여 주세요. 알아볼 수 있는 얼굴, 표정, 자세, 옷, 구도, 조명, 배경은 유지하고 두피의 머리카락만 바꿔 주세요. 글자, 로고, 문신, 장신구, 안경을 추가하지 마세요. 사실적인 사진, 같은 카메라 각도, 자연스러운 피부 질감, 미화 없음.",
  },
};

const buzzCutFilterPromptCopy: Record<
  MarketingLocale,
  Pick<MarketingPrompt, "title" | "description" | "prompt">
> = {
  en: {
    title: "Preview a buzz cut",
    description: "Edit the instruction to choose a 3–5 mm buzz, crew cut, fade, or texture.",
    prompt:
      "Give this adult a very short 3 mm buzz cut with clippers all over, visible scalp through the even stubble, and a natural hairline. Keep the same recognizable adult, face, expression, pose, clothes, framing, lighting, and background; change only the hairstyle. Do not add text, logos, tattoos, jewelry, or glasses. Photorealistic, same camera angle, natural skin texture, no beautification.",
  },
  "zh-CN": {
    title: "预览寸头",
    description: "修改下方文字，选择 3–5 毫米寸头、圆寸、渐变或纹理。",
    prompt:
      "给这位成年人一个约 3 毫米、贴头皮的短寸头，推剪均匀，发茬间能看到头皮，发际线自然。保留同一个人可辨认的五官、表情、姿势、衣服、构图、光线和背景；只改变发型。不要添加文字、logo、纹身、首饰或眼镜。写实摄影，保持同一机位和自然皮肤质感，不要美化。",
  },
  ja: {
    title: "バズカットのプレビュー",
    description: "下の文を編集し、3〜5mmのバズ、クルーカット、フェード、テクスチャを指定できます。",
    prompt:
      "この大人に、自然な生え際の約3mmのごく短いバズカットをしてください。バリカンで均一に刈り、短い毛の間から頭皮が見えるようにします。同一人物と分かる顔立ち、表情、姿勢、服、構図、光、背景を保ち、髪型だけを変えてください。文字、ロゴ、入れ墨、装飾品、眼鏡を追加しないでください。写実的な写真、同じカメラ角度、自然な肌の質感、美化なし。",
  },
  ko: {
    title: "버즈컷 미리보기",
    description: "아래 문구를 수정해 3–5mm 버즈, 크루컷, 페이드, 텍스처를 선택하세요.",
    prompt:
      "이 성인에게 자연스러운 헤어라인의 약 3mm 매우 짧은 버즈컷을 해 주세요. 바리캉으로 균일하게 밀고, 짧은 머리 사이로 두피가 보이게 해 주세요. 알아볼 수 있는 얼굴, 표정, 자세, 옷, 구도, 조명, 배경은 유지하고 헤어스타일만 바꿔 주세요. 글자, 로고, 문신, 장신구, 안경을 추가하지 마세요. 사실적인 사진, 같은 카메라 각도, 자연스러운 피부 질감, 미화 없음.",
  },
};

const designStylePromptMeta: Record<
  (typeof designStyleSlugs)[number],
  { slug: string; title: string; description: string; thumbnail: string }
> = {
  "ai-dreamcore-generator": {
    slug: "photo-to-dreamcore",
    title: "dreamcore",
    description: "Transform one photo into dreamcore style.",
    thumbnail: "/design-tools/dreamcore-film-flower-field-result.webp",
  },
  "ai-fauvism-generator": {
    slug: "photo-to-fauvism",
    title: "fauvism",
    description: "Transform one photo into fauvism style.",
    thumbnail: "/design-tools/fauvism-result.webp",
  },
  "ai-christmas-photo": {
    slug: "photo-to-christmas",
    title: "Christmas portrait",
    description: "Turn one photo into a warm Christmas portrait with the same face.",
    thumbnail: "/design-tools/christmas-result.webp",
  },
};

const rawInternalToolPrompts = {
  "ai-age-filter": [
    {
      slug: "age-edit-portrait",
      title: ageFilterPromptCopy.en.title,
      description: ageFilterPromptCopy.en.description,
      mediaType: "image",
      category: ["ad-creative"],
      recommendedModel: "gpt-image-2.5-flare",
      compatibleModels: ["gpt-image-2.5-flare"],
      thumbnail: "/ai-age-filter/portrait-older.webp",
      prompt: ageFilterPromptCopy.en.prompt,
      suggestedParams: { aspectRatio: "auto", outputs: 1 },
      aspectRatio: "4 / 5",
      featured: false,
    },
  ],
  "bald-filter": [
    {
      slug: "bald-filter-portrait",
      title: baldFilterPromptCopy.en.title,
      description: baldFilterPromptCopy.en.description,
      mediaType: "image",
      category: ["ad-creative"],
      recommendedModel: "gpt-image-2.5-flare",
      compatibleModels: ["gpt-image-2.5-flare"],
      thumbnail: "/bald-filter/result-01.webp",
      prompt: baldFilterPromptCopy.en.prompt,
      suggestedParams: { aspectRatio: "auto", outputs: 1 },
      aspectRatio: "4 / 5",
      featured: false,
    },
  ],
  "buzz-cut-filter": [
    {
      slug: "buzz-cut-filter-portrait",
      title: buzzCutFilterPromptCopy.en.title,
      description: buzzCutFilterPromptCopy.en.description,
      mediaType: "image",
      category: ["ad-creative"],
      recommendedModel: "gpt-image-2.5-flare",
      compatibleModels: ["gpt-image-2.5-flare"],
      thumbnail: "/buzz-cut-filter/result-01.webp",
      prompt: buzzCutFilterPromptCopy.en.prompt,
      suggestedParams: { aspectRatio: "auto", outputs: 1 },
      aspectRatio: "4 / 5",
      featured: false,
    },
  ],
  ...Object.fromEntries(
    photoArtSlugs.map((slug) => [
      slug,
      [
        {
          slug,
          title: slug,
          description: "Transform your photo into a painted image.",
          mediaType: "image",
          category: ["ad-creative"],
          recommendedModel: "gpt-image-2.5-flare",
          compatibleModels: ["gpt-image-2.5-flare"],
          thumbnail: `/${slug}/example-1.webp`,
          prompt: "",
          suggestedParams: { aspectRatio: "auto", outputs: 1 },
          aspectRatio: "3 / 2",
          featured: false,
        } satisfies MarketingPrompt,
      ],
    ]),
  ),
  ...Object.fromEntries(
    designStyleSlugs.map((slug) => {
      const meta = designStylePromptMeta[slug];
      return [
        slug,
        [
          {
            slug: meta.slug,
            title: meta.title,
            description: meta.description,
            mediaType: "image",
            category: ["ad-creative"],
            recommendedModel: "gpt-image-2.5-flare",
            compatibleModels: ["gpt-image-2.5-flare"],
            thumbnail: meta.thumbnail,
            prompt: "",
            suggestedParams: { aspectRatio: "auto", outputs: 1 },
            aspectRatio: "4 / 5",
            featured: false,
          } satisfies MarketingPrompt,
        ],
      ];
    }),
  ),
  "ai-watermark-remover": [
    {
      slug: "automatic-watermark-cleanup",
      title: "Automatic watermark cleanup",
      description:
        "Detect and remove removable watermarks from an image the user owns or has permission to edit.",
      mediaType: "image",
      category: ["ad-creative"],
      recommendedModel: "gpt-image-2.5-flare",
      compatibleModels: ["gpt-image-2.5-flare"],
      thumbnail: "/ai-watermark-remover/sneaker-proof-after.webp",
      prompt: "",
      suggestedParams: { aspectRatio: "4:3", outputs: 1 },
      aspectRatio: "4 / 3",
      featured: false,
    },
  ],
  "cut-paper-collage-maker": [
    {
      slug: "photo-to-minimalist-cut-paper-collage",
      title: "Minimalist cut paper collage",
      description:
        "Reduce one photo to a few recognizable paper shapes, dry-brush marks, and calm negative space.",
      mediaType: "image",
      category: ["ad-creative"],
      recommendedModel: "gpt-image-2.5-flare",
      compatibleModels: ["gpt-image-2.5-flare"],
      thumbnail: "/style-collection/collage-after.webp",
      prompt: "",
      suggestedParams: { aspectRatio: "4:5", outputs: 1 },
      aspectRatio: "4 / 5",
      featured: false,
    },
  ],
  "ai-vintage-poster-maker": [
    {
      slug: "photo-to-vintage-poster",
      title: "Vintage print poster",
      description: "Turn one photo into a tactile mid-century print poster.",
      mediaType: "image",
      category: ["ad-creative"],
      recommendedModel: "gpt-image-2.5-flare",
      compatibleModels: ["gpt-image-2.5-flare"],
      thumbnail: "/style-collection/vintage-after.webp",
      prompt: "",
      suggestedParams: { aspectRatio: "4:5", outputs: 1 },
      aspectRatio: "4 / 5",
      featured: false,
    },
  ],
  "ai-risograph-generator": [
    {
      slug: "photo-to-risograph",
      title: "Risograph print",
      description: "Turn one photo into a fluorescent risograph print with offset spot inks.",
      mediaType: "image",
      category: ["ad-creative"],
      recommendedModel: "gpt-image-2.5-flare",
      compatibleModels: ["gpt-image-2.5-flare"],
      thumbnail: "/risograph/watermelon-after.webp",
      prompt: "",
      suggestedParams: { aspectRatio: "4:5", outputs: 1 },
      aspectRatio: "4 / 5",
      featured: false,
    },
  ],
  "ai-cyanotype-generator": [
    {
      slug: "photo-to-cyanotype",
      title: "Cyanotype photogram",
      description: "Turn one photo into a Prussian-blue cyanotype photogram on textured paper.",
      mediaType: "image",
      category: ["ad-creative"],
      recommendedModel: "gpt-image-2.5-flare",
      compatibleModels: ["gpt-image-2.5-flare"],
      thumbnail: "/cyanotype/lace-after.webp",
      prompt: "",
      suggestedParams: { aspectRatio: "4:5", outputs: 1 },
      aspectRatio: "4 / 5",
      featured: false,
    },
  ],
  "ai-stipple-generator": [
    {
      slug: "photo-to-stipple",
      title: "Ink stipple drawing",
      description: "Turn one photo into classical ink stipple / pointillism on paper.",
      mediaType: "image",
      category: ["ad-creative"],
      recommendedModel: "gpt-image-2.5-flare",
      compatibleModels: ["gpt-image-2.5-flare"],
      thumbnail: "/stipple/portrait-after.webp",
      prompt: "",
      suggestedParams: { aspectRatio: "4:5", outputs: 1 },
      aspectRatio: "4 / 5",
      featured: false,
    },
  ],
  "ai-woodcut-generator": [
    {
      slug: "photo-to-woodcut",
      title: "Woodcut relief print",
      description: "Turn one photo into a classical woodcut / relief print on cream paper.",
      mediaType: "image",
      category: ["ad-creative"],
      recommendedModel: "gpt-image-2.5-flare",
      compatibleModels: ["gpt-image-2.5-flare"],
      thumbnail: "/woodcut/lighthouse-after.webp",
      prompt: "",
      suggestedParams: { aspectRatio: "4:5", outputs: 1 },
      aspectRatio: "4 / 5",
      featured: false,
    },
  ],
  "ai-etching-generator": [
    {
      slug: "photo-to-etching",
      title: "Intaglio etching print",
      description:
        "Turn one photo into a classical intaglio / copper-plate etching on cream paper.",
      mediaType: "image",
      category: ["ad-creative"],
      recommendedModel: "gpt-image-2.5-flare",
      compatibleModels: ["gpt-image-2.5-flare"],
      thumbnail: "/etching/owl-after.webp",
      prompt: "",
      suggestedParams: { aspectRatio: "4:5", outputs: 1 },
      aspectRatio: "4 / 5",
      featured: false,
    },
  ],
  "ai-linocut-generator": [
    {
      slug: "photo-to-linocut",
      title: "Linoleum block print",
      description: "Turn one photo into a classical linocut / linoleum block print on cream paper.",
      mediaType: "image",
      category: ["ad-creative"],
      recommendedModel: "gpt-image-2.5-flare",
      compatibleModels: ["gpt-image-2.5-flare"],
      thumbnail: "/linocut/fox-after.webp",
      prompt: "",
      suggestedParams: { aspectRatio: "4:5", outputs: 1 },
      aspectRatio: "4 / 5",
      featured: false,
    },
  ],
  "ai-silkscreen-generator": [
    {
      slug: "photo-to-silkscreen",
      title: "Silkscreen print",
      description:
        "Turn one photo into a classical silkscreen / screen-print on cream or poster paper.",
      mediaType: "image",
      category: ["ad-creative"],
      recommendedModel: "gpt-image-2.5-flare",
      compatibleModels: ["gpt-image-2.5-flare"],
      thumbnail: "/silkscreen/guitar-after.webp",
      prompt: "",
      suggestedParams: { aspectRatio: "4:5", outputs: 1 },
      aspectRatio: "4 / 5",
      featured: false,
    },
  ],
  "photo-to-anime": [
    {
      slug: "photo-to-anime-redraw",
      title: "Photo to anime",
      description: "Turn one portrait into a polished anime frame.",
      mediaType: "image",
      category: ["ad-creative"],
      recommendedModel: "gpt-image-2.5-flare",
      compatibleModels: ["gpt-image-2.5-flare"],
      thumbnail: "/style-collection/anime-after.webp",
      prompt: "",
      suggestedParams: { aspectRatio: "4:5", outputs: 1 },
      aspectRatio: "4 / 5",
      featured: false,
    },
  ],
  "photo-to-comic": [
    {
      slug: "photo-to-western-comic",
      title: "Photo to Western comic",
      description: "Turn one portrait into inked Western comic art.",
      mediaType: "image",
      category: ["ad-creative"],
      recommendedModel: "gpt-image-2.5-flare",
      compatibleModels: ["gpt-image-2.5-flare"],
      thumbnail: "/style-collection/comic-after.webp",
      prompt: "",
      suggestedParams: { aspectRatio: "4:5", outputs: 1 },
      aspectRatio: "4 / 5",
      featured: false,
    },
  ],
  "ai-claymation-filter": [
    {
      slug: "photo-to-claymation",
      title: "Photo to claymation",
      description: "Turn a person, pet, or still life into a handmade stop-motion clay scene.",
      mediaType: "image",
      category: ["ad-creative"],
      recommendedModel: "gpt-image-2.5-flare",
      compatibleModels: ["gpt-image-2.5-flare"],
      thumbnail: "/cartoon-styles/clay-pet.webp",
      prompt: "",
      suggestedParams: { aspectRatio: "4:5", outputs: 1 },
      aspectRatio: "4 / 5",
      featured: false,
    },
  ],
} satisfies Record<string, MarketingPrompt[]>;

const fixedStyleToolSlugs = new Set([
  retroPosterSlug,
  bigHeadPhotoSlug,
  ...photoArtSlugs,
  ...designStyleSlugs,
  "ai-vintage-poster-maker",
  "ai-risograph-generator",
  "ai-cyanotype-generator",
  "ai-stipple-generator",
  "ai-woodcut-generator",
  "ai-etching-generator",
  "ai-linocut-generator",
  "ai-silkscreen-generator",
  "cut-paper-collage-maker",
  "photo-to-anime",
  "photo-to-comic",
  "ai-claymation-filter",
]);

const internalToolPrompts = Object.fromEntries(
  Object.entries(rawInternalToolPrompts).map(([toolSlug, prompts]) => [
    toolSlug,
    promptSchema.array().parse(prompts),
  ]),
) as Record<string, MarketingPrompt[]>;

const localizedAgeFilterPrompts = Object.fromEntries(
  MARKETING_LOCALES.map((locale) => [
    locale,
    internalToolPrompts["ai-age-filter"].map((prompt) => ({
      ...prompt,
      ...ageFilterPromptCopy[locale],
    })),
  ]),
) as Record<MarketingLocale, MarketingPrompt[]>;

const localizedBaldFilterPrompts = Object.fromEntries(
  MARKETING_LOCALES.map((locale) => [
    locale,
    internalToolPrompts["bald-filter"].map((prompt) => ({
      ...prompt,
      ...baldFilterPromptCopy[locale],
    })),
  ]),
) as Record<MarketingLocale, MarketingPrompt[]>;

const localizedBuzzCutFilterPrompts = Object.fromEntries(
  MARKETING_LOCALES.map((locale) => [
    locale,
    internalToolPrompts["buzz-cut-filter"].map((prompt) => ({
      ...prompt,
      ...buzzCutFilterPromptCopy[locale],
    })),
  ]),
) as Record<MarketingLocale, MarketingPrompt[]>;

export function getInternalToolPrompts(toolSlug: string, locale: MarketingLocale = "en") {
  if (toolSlug === retroPosterSlug) return [getRetroPosterPreset(locale)];
  if (toolSlug === bigHeadPhotoSlug) return [getBigHeadPhotoPreset(locale)];
  if (toolSlug === futureArtSlug) return [getFutureArtPreset(locale)];
  if (toolSlug === "ai-age-filter") return localizedAgeFilterPrompts[locale];
  if (toolSlug === "bald-filter") return localizedBaldFilterPrompts[locale];
  if (toolSlug === "buzz-cut-filter") return localizedBuzzCutFilterPrompts[locale];
  return internalToolPrompts[toolSlug] ?? [];
}

export function isFixedStyleMarketingTool(toolSlug: string) {
  return fixedStyleToolSlugs.has(toolSlug);
}
