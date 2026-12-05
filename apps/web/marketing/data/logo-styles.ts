import { LOGO_MODELS, LOGO_STYLE_DIRECTIONS } from "@repo/shared";
import { DEFAULT_LOCALE, type MarketingLocale } from "../lib/i18n";
import type { MarketingPrompt } from "./schemas";

export const logoExamples = [
  {
    slug: "logo-style-modular-geometric-wordmark",
    id: "knot",
    brand: "KNOT",
    model: "gpt-image-2.5-flare",
    brief:
      "Brand: KNOT. A movement and logistics studio. A single ingenious interlocking ribbon forms a bold K symbol, paired with a tightly spaced custom geometric KNOT wordmark. Electric tangerine symbol and almost-black type on warm ivory. Strong editorial identity, architectural geometry, not a generic chain link. One centered lockup, logo fills roughly 65 percent of the square.",
    title: {
      en: "Geometric symbol",
      "zh-CN": "几何符号",
      ja: "幾何学シンボル",
      ko: "기하학 심볼",
    },
    description: {
      en: "Bold geometry and clever negative space.",
      "zh-CN": "鲜明几何与巧妙负形。",
      ja: "大胆な幾何学と巧みな余白。",
      ko: "대담한 기하학과 영리한 여백.",
    },
  },
  {
    slug: "logo-style-lettermark",
    id: "atelier-r",
    brand: "ATELIER R",
    model: "gpt-image-2",
    brief:
      "Brand: ATELIER R. An independent fashion and furniture studio. Draw an elegant oversized AR monogram using high-contrast, sculptural serif ligatures with one shared stroke. A tiny but readable ATELIER R wordmark beneath. Deep aubergine on very pale blush. Quiet but unusual, not a copy of any fashion house. One centered identity, substantial scale.",
    title: {
      en: "Editorial monogram",
      "zh-CN": "优雅字母组合",
      ja: "エディトリアル・モノグラム",
      ko: "에디토리얼 모노그램",
    },
    description: {
      en: "Custom initials with sculptural serif forms.",
      "zh-CN": "用雕塑感衬线定制品牌首字母。",
      ja: "彫刻的なセリフでイニシャルを設計。",
      ko: "조각적인 세리프로 이니셜을 디자인해요.",
    },
  },
  {
    slug: "logo-style-monoline-constructed-wordmark",
    id: "loop",
    brand: "loop",
    model: "gpt-image-2.5-flare",
    brief:
      "Brand name exactly: loop. A music discovery community. Invent a fluid lowercase connected wordmark whose double oo forms a continuous rhythmic loop, with thick smooth monoline strokes and open counters. Warm bright coral-red letters on solid pale butter yellow. Joyful, legible, memorable lettering. Only the word loop, no supporting icon or text. Fill 70 percent of canvas width.",
    title: {
      en: "Flowing wordmark",
      "zh-CN": "流动连笔字标",
      ja: "流れるワードマーク",
      ko: "흐르는 워드마크",
    },
    description: {
      en: "Connected letters with a distinctive rhythm.",
      "zh-CN": "用连笔与节奏赋予名字个性。",
      ja: "つながる文字に独自のリズムを。",
      ko: "이어지는 글자에 독특한 리듬을.",
    },
  },
  {
    slug: "logo-style-app-icon",
    id: "tidal",
    brand: "TIDAL",
    model: "gpt-image-2.5-flare",
    brief:
      "Brand: TIDAL. A fictional ocean-data product identity study. Design a striking abstract folded wave symbol from two precise swept shapes, cobalt blue meeting luminous cyan, with an expressive geometric TIDAL wordmark below. Very pale icy blue background. More distinctive than a literal wave icon. One flat primary lockup, no enclosing app tile, no mockup.",
    title: {
      en: "Digital symbol",
      "zh-CN": "数字产品符号",
      ja: "デジタルシンボル",
      ko: "디지털 심볼",
    },
    description: {
      en: "A compact mark with confident color.",
      "zh-CN": "大胆用色的小尺寸识别符号。",
      ja: "小さくても印象に残る色と形。",
      ko: "작아도 눈에 띄는 색과 형태.",
    },
  },
  {
    slug: "logo-style-landmark-typography",
    id: "porto",
    brand: "PORTO",
    model: "gpt-image-2",
    brief:
      "Brand name exactly: PORTO. A small independent architecture journal. Custom bold condensed block lettering with arched interior counters inspired by old stone arcades. One subtle arch shared between the R and T. Burnt brick red on pale sandstone. Editorial, strong typographic composition, no separate building illustration. One oversized readable wordmark.",
    title: {
      en: "Architectural type",
      "zh-CN": "建筑感字标",
      ja: "建築的な文字",
      ko: "건축적 타이포",
    },
    description: {
      en: "Place and structure built into the letters.",
      "zh-CN": "把地域与结构融入字形。",
      ja: "土地と構造を文字に織り込む。",
      ko: "장소와 구조를 글자에 담아요.",
    },
  },
  {
    slug: "logo-style-badge-emblem",
    id: "common-ground",
    brand: "COMMON GROUND",
    model: "gpt-image-2.5-flare",
    brief:
      "Brand: COMMON GROUND. A neighborhood coffee roastery. Create a warm round-edged heritage emblem of two hands passing a coffee cup, using bold irregular linocut-style flat shapes and beautifully fitted COMMON GROUND lettering. Deep vermilion ink on pale warm cream. No dates, no extra slogan, no distressed background. Simple, human, energetic identity.",
    title: {
      en: "Heritage emblem",
      "zh-CN": "复古徽章",
      ja: "ヘリテージ・エンブレム",
      ko: "헤리티지 엠블럼",
    },
    description: {
      en: "Warm illustration meets fitted lettering.",
      "zh-CN": "温暖图形与精心排布的文字。",
      ja: "温かな図案と緻密な文字配置。",
      ko: "따뜻한 그림과 세심한 글자 배치.",
    },
  },
  {
    slug: "logo-style-storybook-silhouette",
    id: "moss-moon",
    brand: "MOSS & MOON",
    model: "gpt-image-2.5-flare",
    brief:
      "Brand name: MOSS & MOON. An independent woodland children's bookshop. A curious curled fox forms a crescent moon in its negative space; a single little leaf makes the ear. Warm orange fox, deep forest-green hand-drawn MOSS & MOON lettering on pale pistachio. Charming confident silhouette, sparse flat shapes, no scene or decorative border. One centered logo lockup.",
    title: {
      en: "Characterful mascot",
      "zh-CN": "个性吉祥物",
      ja: "個性あるマスコット",
      ko: "개성 있는 마스코트",
    },
    description: {
      en: "A memorable personality in a few shapes.",
      "zh-CN": "用少量形状塑造鲜明性格。",
      ja: "少ない形で忘れられない個性を。",
      ko: "적은 형태로 기억에 남는 개성을.",
    },
  },
  {
    slug: "logo-style-expressive-wordmark",
    id: "squish",
    brand: "SQUISH",
    model: "gpt-image-2.5-flare",
    brief:
      "Brand name exactly: SQUISH. An experimental soft-drink brand. Invent a wild but readable chunky lowercase squish wordmark with exaggerated squeezed oval counters and a compressed bouncing rhythm. Acid-lime lettering on solid deep grape-purple. Flat color, utterly graphic, custom type as the hero, no 3D shine, no extra icon. One large wordmark with generous margins.",
    title: {
      en: "Expressive lettering",
      "zh-CN": "夸张趣味字标",
      ja: "表情豊かなレタリング",
      ko: "표현적인 레터링",
    },
    description: {
      en: "Playful custom type that owns the spotlight.",
      "zh-CN": "让大胆、有趣的定制字体成为主角。",
      ja: "大胆で遊び心ある文字を主役に。",
      ko: "대담하고 유쾌한 글자를 주인공으로.",
    },
  },
] as const;

export function getLogoStylePrompts(locale: MarketingLocale = DEFAULT_LOCALE): MarketingPrompt[] {
  return logoExamples.map((style) => ({
    slug: style.slug,
    title: style.title[locale],
    description: style.description[locale],
    mediaType: "image",
    category: ["ad-creative"],
    recommendedModel: LOGO_MODELS[0],
    compatibleModels: [...LOGO_MODELS],
    thumbnail: `/logo-generator/${style.id}-thumb.webp`,
    aspectRatio: "1 / 1",
    featured: false,
    prompt: `logo direction: ${LOGO_STYLE_DIRECTIONS[style.slug]}`,
    suggestedParams: { aspectRatio: "1:1", outputs: 1 },
  }));
}
