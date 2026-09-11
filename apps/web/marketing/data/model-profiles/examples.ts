import type { MarketingLocale } from "../../lib/i18n";

export type ModelProfileExample = {
  id: string;
  slug: string;
  modelId: string;
  kind: "image" | "video";
  src: string;
  poster?: string;
  duration?: number;
  resolution?: string;
  hasAudio?: boolean;
  title: Record<MarketingLocale, string>;
  prompt: string;
  aspectRatio: string;
};

// Original provider outputs; prompts and task provenance are recorded in docs/marketing/model-profile-examples.md.
export const modelProfileExamples: ModelProfileExample[] = [
  {
    id: "nano-banana-pro-coffee",
    slug: "nano-banana-pro",
    modelId: "nano-banana-pro",
    kind: "image",
    src: "/model-profiles/nano-banana-pro-coffee.webp",
    title: {
      en: "From bean to cup: a visual process",
      "zh-CN": "从咖啡豆到杯中的流程图",
      ja: "豆から一杯までの図解",
      ko: "원두에서 한 잔까지의 과정",
    },
    prompt:
      'Design a beautiful landscape editorial infographic titled exactly "FROM BEAN TO CUP". Three clearly separated equal columns with exact short labels "1 ROAST", "2 GRIND", "3 BREW". Column one: an artistic copper roasting drum and a few roasted brown coffee beans; column two: a sculptural black hand grinder with a small pile of grounds; column three: a glass pour-over dripper above a simple cream cup. Fine curved arrows connect the three stages left to right. Warm ivory paper background, deep espresso-brown typography, burnt orange accents, elegant crisp isometric illustrations, careful spacing, legible text, premium magazine design. No extra words or diagrams.',
    aspectRatio: "16:9",
  },
  {
    id: "nano-banana-pro-still-life",
    slug: "nano-banana-pro",
    modelId: "nano-banana-pro",
    kind: "image",
    src: "/model-profiles/nano-banana-pro-still-life.webp",
    title: {
      en: "Glass, light and caustics",
      "zh-CN": "玻璃、光线与焦散",
      ja: "ガラスと光の集光模様",
      ko: "유리와 빛의 굴절",
    },
    prompt:
      "A high-end studio photograph of three translucent amber glass espresso cups arranged diagonally on a pale sage plinth. A single orange slice in the foreground, hard afternoon sunlight through blinds from upper left, realistic caustics through glass, natural small imperfections, editorial still life with clear material separation. Landscape, no text or brands.",
    aspectRatio: "16:9",
  },
  {
    id: "flux-2-studio",
    slug: "flux-2",
    modelId: "flux-2-pro",
    kind: "image",
    src: "/model-profiles/flux-2-studio.webp",
    title: {
      en: "An interior built from a brief",
      "zh-CN": "按空间描述构建室内",
      ja: "指示から組み立てる空間",
      ko: "설명으로 구성한 실내",
    },
    prompt:
      "Architectural interior photograph of a tiny coastal bookshop with curving blonde plywood shelves, a large round window on the right revealing a stormy blue sea, one red reading chair on the left, and a low table with three books. Diffuse afternoon light, realistic joinery and paper textures, eye-level wide lens, calm restrained composition. Landscape, no readable text, no people.",
    aspectRatio: "16:9",
  },
  {
    id: "flux-2-poster-contrast",
    slug: "flux-2",
    modelId: "flux-2-pro",
    kind: "image",
    src: "/model-profiles/flux-2-poster-contrast.webp",
    title: {
      en: "Editorial type meets still life",
      "zh-CN": "排版与静物结合",
      ja: "文字と静物のエディトリアル",
      ko: "타이포그래피와 정물",
    },
    prompt:
      'Original editorial poster, landscape format. The entire background is a solid very dark oxblood burgundy. On the left half, exact headline "SLOW SUNDAY" in huge bright ivory serif typography with strong high contrast. Exact smaller bright ivory line "COFFEE & RECORDS" below it. On the right half, a polished chrome espresso portafilter and black vinyl record overlap on dark burgundy velvet, lit by a narrow studio spotlight. Keep all typography on dark burgundy only; no cream panels. Tactile printed paper grain, carefully aligned graphic design, generous left margin, only these two lines of text.',
    aspectRatio: "16:9",
  },
  {
    id: "gpt-image-1-5-ad",
    slug: "gpt-image-1-5",
    modelId: "gpt-image-1.5",
    kind: "image",
    src: "/model-profiles/gpt-image-1-5-ad.webp",
    title: {
      en: "A complete product advertisement",
      "zh-CN": "商品与文案同框",
      ja: "商品とコピーを一枚に",
      ko: "제품과 문구를 한 장에",
    },
    prompt:
      'Design a premium landscape advertisement for a fictional herbal sparkling drink. A single frosted mint-green can on a peach terrazzo block, a lime half at the lower right, condensation, crisp studio lighting. Exact large dark-green headline at left "A LITTLE FRESH AIR" and smaller text "MINT + LIME". Can label reads "BREEZE". Clean legible typography, spacious balanced composition, original brand concept.',
    aspectRatio: "3:2",
  },
  {
    id: "gpt-image-1-5-paper",
    slug: "gpt-image-1-5",
    modelId: "gpt-image-1.5",
    kind: "image",
    src: "/model-profiles/gpt-image-1-5-paper.webp",
    title: {
      en: "Follow a paper-cut composition",
      "zh-CN": "按要求组织剪纸构图",
      ja: "切り絵の構図を指定する",
      ko: "구도를 지정한 종이 공예",
    },
    prompt:
      "An original layered paper-cut illustration of a small orange fox curled around a blue ceramic teacup in an autumn forest. The fox is left of center, the teacup right of center; a crescent moon occupies the upper right, three oak leaves in foreground. Visible paper fibers, crisp cut edges, delicate cast shadows, warm cream background, flat graphic forms with real craft texture. Landscape, no text.",
    aspectRatio: "3:2",
  },
  {
    id: "seedream-4-5-fashion",
    slug: "seedream-4-5",
    modelId: "seedream-4.5",
    kind: "image",
    src: "/model-profiles/seedream-4-5-fashion.webp",
    title: {
      en: "Light and textile detail",
      "zh-CN": "光影与衣料细节",
      ja: "光と布地のディテール",
      ko: "빛과 옷감의 디테일",
    },
    prompt:
      "Fashion editorial photograph: a woman with short dark hair wearing a sculptural cobalt-blue pleated coat stands in a pale sandstone courtyard. Wind gently opens the pleats, warm morning light outlines the fabric, full body in three-quarter view, off-center composition with generous architectural negative space. Sharp textile detail, authentic skin texture, restrained luxury magazine art direction. Landscape, no text.",
    aspectRatio: "16:9",
  },
  {
    id: "seedream-4-5-product",
    slug: "seedream-4-5",
    modelId: "seedream-4.5",
    kind: "image",
    src: "/model-profiles/seedream-4-5-product.webp",
    title: {
      en: "Metal and glass in a product shot",
      "zh-CN": "商品摄影中的金属与玻璃",
      ja: "商品写真の金属とガラス",
      ko: "제품 사진의 금속과 유리",
    },
    prompt:
      "Premium studio still life of a brushed copper fountain pen resting diagonally across a cream notebook on dark green marble. A small clear glass ink bottle behind it, soft window reflection, close-focus commercial photography with precise metal edges and believable reflections. Landscape composition, blank notebook, no text or brands.",
    aspectRatio: "16:9",
  },
  {
    id: "seedream-5-lite-layout",
    slug: "seedream-5-lite",
    modelId: "seedream-5-lite",
    kind: "image",
    src: "/model-profiles/seedream-5-lite-layout.webp",
    title: {
      en: "Typography and botanical layout",
      "zh-CN": "文字与植物版式",
      ja: "文字と植物のレイアウト",
      ko: "글자와 식물의 레이아웃",
    },
    prompt:
      'Original landscape editorial poster for a fictional botanical exhibition. Exact large title "GROW SLOW" at top left, smaller text "BOTANICAL STUDIES" underneath. Arrange a giant sculptural fern leaf on the right, two tiny ceramic pots at bottom left. Cream paper, forest green typography, restrained halftone texture, elegant asymmetric layout, generous whitespace, no extra words.',
    aspectRatio: "16:9",
  },
  {
    id: "seedream-5-lite-room",
    slug: "seedream-5-lite",
    modelId: "seedream-5-lite",
    kind: "image",
    src: "/model-profiles/seedream-5-lite-room.webp",
    title: {
      en: "Several objects, one coherent room",
      "zh-CN": "多个物件组成一致空间",
      ja: "複数の物をひとつの空間に",
      ko: "여러 사물이 있는 일관된 공간",
    },
    prompt:
      "Photorealistic reading nook in a small urban apartment. Must include a saffron upholstered armchair at left, a narrow walnut bookshelf at rear center, a cylindrical paper floor lamp at right, and one large monstera leaf in foreground. Rain on the window, cool exterior light balanced with warm lamp glow, natural material textures. Landscape, no people or text.",
    aspectRatio: "16:9",
  },
  {
    id: "seedream-5-pro-material",
    slug: "seedream-5-pro",
    modelId: "seedream-5-pro",
    kind: "image",
    src: "/model-profiles/seedream-5-pro-material.webp",
    title: {
      en: "Three contrasting materials",
      "zh-CN": "三种不同材质的对照",
      ja: "三つの素材の対比",
      ko: "세 가지 소재의 대비",
    },
    prompt:
      "An elegant commercial still life of a folded iridescent silk scarf spilling over a rough charcoal basalt cube beside a polished silver sphere. One small dried orange flower on the silk. Directional softbox lighting, subtle reflections and shadows, tactile contrast among cloth stone and mirror metal, museum-quality composition. Landscape, no text.",
    aspectRatio: "16:9",
  },
  {
    id: "seedream-5-pro-type",
    slug: "seedream-5-pro",
    modelId: "seedream-5-pro",
    kind: "image",
    src: "/model-profiles/seedream-5-pro-type.webp",
    title: {
      en: "A sculptural editorial cover",
      "zh-CN": "雕塑感设计封面",
      ja: "彫刻的なデザイン表紙",
      ko: "조각적인 디자인 표지",
    },
    prompt:
      'Landscape editorial cover for a fictional design journal. Exact text "FORM / FIELD" in giant tightly set black letters at upper left, small text "OBJECTS IN BALANCE" at lower left. A sculptural crimson chair made from one folded steel sheet floats visually on a pale warm-grey background with a natural grounding shadow, clean industrial design photograph, crisp typography, no extra words.',
    aspectRatio: "16:9",
  },
  {
    id: "midjourney-8-2",
    slug: "midjourney",
    modelId: "midjourney-v8.2",
    kind: "image",
    src: "/model-profiles/midjourney-8-2.webp",
    title: {
      en: "V8.2 · Alpine observatory",
      "zh-CN": "V8.2 · 雪山天文台",
      ja: "V8.2 · 雪山の天文台",
      ko: "V8.2 · 설산의 천문대",
    },
    prompt:
      "An abandoned alpine observatory at blue hour, a giant warm brass telescope visible through an open circular dome, tiny pools of amber light in deep indigo snow, wind-blown snow tracing delicate curves, cinematic architectural photography, beautiful tactile metal and frost, wide landscape composition, no people, no text.",
    aspectRatio: "16:9",
  },
  {
    id: "midjourney-8-1",
    slug: "midjourney",
    modelId: "midjourney-v8.1",
    kind: "image",
    src: "/model-profiles/midjourney-8-1.webp",
    title: {
      en: "V8.1 · The same brief",
      "zh-CN": "V8.1 · 同一份描述",
      ja: "V8.1 · 同じプロンプト",
      ko: "V8.1 · 같은 프롬프트",
    },
    prompt:
      "An abandoned alpine observatory at blue hour, a giant warm brass telescope visible through an open circular dome, tiny pools of amber light in deep indigo snow, wind-blown snow tracing delicate curves, cinematic architectural photography, beautiful tactile metal and frost, wide landscape composition, no people, no text.",
    aspectRatio: "16:9",
  },
  {
    id: "midjourney-7",
    slug: "midjourney",
    modelId: "midjourney-v7",
    kind: "image",
    src: "/model-profiles/midjourney-7.webp",
    title: {
      en: "V7 · The same brief",
      "zh-CN": "V7 · 同一份描述",
      ja: "V7 · 同じプロンプト",
      ko: "V7 · 같은 프롬프트",
    },
    prompt:
      "An abandoned alpine observatory at blue hour, a giant warm brass telescope visible through an open circular dome, tiny pools of amber light in deep indigo snow, wind-blown snow tracing delicate curves, cinematic architectural photography, beautiful tactile metal and frost, wide landscape composition, no people, no text.",
    aspectRatio: "16:9",
  },
  {
    id: "veo-3-1-motion",
    slug: "veo-3-1",
    modelId: "veo-3.1-fast-generate-preview",
    kind: "video",
    src: "/model-profiles/veo-3-1-motion.mp4",
    title: {
      en: "A slow move through a pottery studio",
      "zh-CN": "缓慢推进的陶艺工坊镜头",
      ja: "陶芸工房へのゆっくりした移動",
      ko: "도예 공방을 천천히 이동하는 카메라",
    },
    prompt:
      "One continuous cinematic shot, slow dolly forward through a sunlit ceramic workshop. A potter turns a small clay bowl on a wheel, hands gently shaping the rim while fine water droplets catch the window light. Natural hand movement, realistic wet clay, shallow depth of field. Soft wheel hum and quiet room ambience. No speech, no text, no cuts.",
    aspectRatio: "16:9",
    poster: "/model-profiles/veo-3-1-motion-poster.webp",
    duration: 4,
    hasAudio: false,
    resolution: "720p",
  },
  {
    id: "kling-3-0-motion",
    slug: "kling-3-0",
    modelId: "kling-v3-pro",
    kind: "video",
    src: "/model-profiles/kling-3-0-motion.mp4",
    title: {
      en: "Track a paper boat through rainwater",
      "zh-CN": "跟拍雨水中的纸船",
      ja: "雨水を進む紙の船を追う",
      ko: "빗물 위 종이배 따라가기",
    },
    prompt:
      "One continuous low-angle tracking shot following a small red origami paper boat drifting along a shallow rain-filled cobblestone gutter. The boat turns gently as water flows around stones, reflections of warm shop windows ripple on the water. Believable water physics and paper folds, cinematic dusk lighting. Quiet rain ambience, no speech, no text, no cuts.",
    aspectRatio: "16:9",
    poster: "/model-profiles/kling-3-0-motion-poster.webp",
    duration: 5,
    hasAudio: false,
    resolution: "1080p",
  },
  {
    id: "seedance-1-5-pro-motion",
    slug: "seedance-1-5-pro",
    modelId: "seedance-v1.5-pro",
    kind: "video",
    src: "/model-profiles/seedance-1-5-pro-motion.mp4",
    title: {
      en: "Latte art, movement and ambient sound",
      "zh-CN": "拉花动作与环境声音",
      ja: "ラテアートの動きと環境音",
      ko: "라테 아트의 움직임과 현장음",
    },
    prompt:
      "A continuous medium close-up of a barista pouring silky steamed milk into a dark blue cup of espresso, creating a simple leaf-shaped latte art pattern. Soft morning light, visible steam, steady hands, realistic liquid motion. Sound of milk pouring and a soft ceramic cup tap. No talking, no text, no cuts, restrained commercial cinematography.",
    aspectRatio: "16:9",
    poster: "/model-profiles/seedance-1-5-pro-motion-poster.webp",
    duration: 5,
    hasAudio: true,
    resolution: "720p",
  },
  {
    id: "happy-horse-motion",
    slug: "happy-horse",
    modelId: "happy-horse",
    kind: "video",
    src: "/model-profiles/happy-horse-motion.mp4",
    title: {
      en: "An orbit around a studio splash",
      "zh-CN": "环绕水花的棚拍镜头",
      ja: "水しぶきを回り込む撮影",
      ko: "물보라를 둘러보는 스튜디오 촬영",
    },
    prompt:
      "A continuous smooth orbit around a single ripe peach dropping into a shallow pool of clear water, an elegant splash rises and falls around it, natural droplets and ripples, pale ivory seamless studio background, crisp high-speed commercial photography aesthetic. No text, no people, no cuts.",
    aspectRatio: "16:9",
    poster: "/model-profiles/happy-horse-motion-poster.webp",
    duration: 5,
    hasAudio: true,
    resolution: "720p",
  },
];
