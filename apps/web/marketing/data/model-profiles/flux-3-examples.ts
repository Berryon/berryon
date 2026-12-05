import type { MarketingLocale } from "../../lib/i18n";
import type { ModelProfileExample } from "./examples";

type RawModelProfileExample = Omit<ModelProfileExample, "observation">;

export const flux3ExampleObservations: Record<string, Record<MarketingLocale, string>> = {
  "flux-3-gallery-sign": {
    en: "Berryon FLUX.3 Image still, 16:9, 1K. A charcoal coat in a night gallery under a wall that reads berryon.ai. Check the wall spelling.",
    "zh-CN":
      "Berryon 的 FLUX.3 Image 成片，16:9，1K。夜色展厅里的炭灰大衣，墙面写着 berryon.ai。核对墙面拼写。",
    ja: "Berryon の FLUX.3 Image 静止画、16:9、1K。夜のギャラリーのチャコールのコートと、berryon.ai と読める壁。綴りを確認する。",
    ko: "Berryon의 FLUX.3 Image 스틸, 16:9, 1K. 밤 갤러리의 차콜 코트, 벽에 berryon.ai가 읽힌다. 철자를 확인한다.",
  },
  "flux-3-stone-coat": {
    en: "Berryon FLUX.3 Image still, 16:9, 1K. A camel coat and black shoes in a travertine hall. The stone is unmarked.",
    "zh-CN": "Berryon 的 FLUX.3 Image 成片，16:9，1K。洞石厅里的驼色大衣和黑皮鞋。石面没有文字。",
    ja: "Berryon の FLUX.3 Image 静止画、16:9、1K。トラバーチンのホールにキャメルのコートと黒い靴。石に文字はない。",
    ko: "Berryon의 FLUX.3 Image 스틸, 16:9, 1K. 트래버틴 홀의 카멜 코트와 검은 구두. 돌에 글자가 없다.",
  },
  "flux-3-rain-court": {
    en: "Berryon FLUX.3 Image still, 9:16, 1K. A black umbrella in a dark rainy courtyard, with one amber window. The stone is unmarked.",
    "zh-CN":
      "Berryon 的 FLUX.3 Image 成片，9:16，1K。暗雨庭院里的黑伞，只有一扇琥珀色窗户。石面没有文字。",
    ja: "Berryon の FLUX.3 Image 静止画、9:16、1K。暗い雨の中庭の黒い傘と、琥珀色の窓が一つ。石に文字はない。",
    ko: "Berryon의 FLUX.3 Image 스틸, 9:16, 1K. 어두운 빗속 안뜰의 검은 우산과 호박색 창문 하나. 돌에 글자가 없다.",
  },
  "flux-3-woven-chair": {
    en: "Berryon FLUX.3 Image still, 16:9, 1K. An olive leather chair and a brass lamp in a dark room. The walls are unmarked.",
    "zh-CN": "Berryon 的 FLUX.3 Image 成片，16:9，1K。暗室里的橄榄绿皮椅和一盏铜灯。墙面没有文字。",
    ja: "Berryon の FLUX.3 Image 静止画、16:9、1K。暗い部屋のオリーブ革の椅子と真鍮のランプ。壁に文字はない。",
    ko: "Berryon의 FLUX.3 Image 스틸, 16:9, 1K. 어두운 방의 올리브 가죽 의자와 황동 램프. 벽에 글자가 없다.",
  },
};

/** Placed before the older amber-glass still life. */
export const flux3LeadExamples: RawModelProfileExample[] = [
  {
    id: "flux-3-gallery-sign",
    slug: "flux-3",
    modelId: "flux-3-image",
    kind: "image",
    src: "/flux-3/gallery-sign.webp",
    imageSize: "1K",
    title: {
      en: "Gallery wall",
      "zh-CN": "展厅字标",
      ja: "ギャラリーの文字",
      ko: "갤러리 사인",
    },
    prompt:
      'Cinematic 16:9 night fashion film still in a pale limestone gallery. A black wall fills the left two thirds. Enormous clean white sans-serif letters on that wall read exactly "berryon.ai" on one line, sharp and correctly spelled, mirrored in the wet stone floor. A person seen only from behind, face hidden, wears a long charcoal wool coat and stands small at the lower right. One hard spotlight, deep shadow, quiet luxury campaign. The only readable text is berryon.ai.',
    aspectRatio: "16:9",
  },
  {
    id: "flux-3-stone-coat",
    slug: "flux-3",
    modelId: "flux-3-image",
    kind: "image",
    src: "/flux-3/stone-coat.webp",
    imageSize: "1K",
    title: {
      en: "Stone hall coat",
      "zh-CN": "石厅大衣",
      ja: "石のホールのコート",
      ko: "돌 홀의 코트",
    },
    prompt:
      "Cinematic 16:9 luxury lookbook still of an empty travertine hall. A camel wool coat drapes over a low stone bench, with a pair of black leather shoes beside it. A single shaft of late afternoon light cuts through dust. Quiet elevated space, unmarked stone walls, blank surfaces, no lettering anywhere.",
    aspectRatio: "16:9",
  },
  {
    id: "flux-3-rain-court",
    slug: "flux-3",
    modelId: "flux-3-image",
    kind: "image",
    src: "/flux-3/rain-court.webp",
    imageSize: "1K",
    title: {
      en: "Rain courtyard",
      "zh-CN": "雨中庭院",
      ja: "雨の中庭",
      ko: "비 오는 안뜰",
    },
    prompt:
      "Vertical 9:16 night ad-film frame. A nearly black stone courtyard in heavy rain. Tall dark columns disappear into shadow. One small amber window high in the frame is the only light, mirrored in the wet paving. A closed black umbrella leans against the nearest dark column. Deep shadow, cinematic luxury campaign, unmarked stone, no lettering anywhere.",
    aspectRatio: "9:16",
  },
  {
    id: "flux-3-woven-chair",
    slug: "flux-3",
    modelId: "flux-3-image",
    kind: "image",
    src: "/flux-3/woven-chair.webp",
    imageSize: "1K",
    title: {
      en: "Woven chair",
      "zh-CN": "编织皮椅",
      ja: "編み皮の椅子",
      ko: "우븐 가죽 의자",
    },
    prompt:
      "Cinematic 16:9 interior campaign still. A low lounge chair woven from wide olive leather straps sits in a dark olive plaster room. One small brass lamp throws a hard side light and a long shadow across the floor. The room holds only the chair and the lamp. Blank walls, unmarked leather, no lettering anywhere.",
    aspectRatio: "16:9",
  },
];
