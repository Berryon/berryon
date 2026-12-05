import type { MarketingLocale } from "../../lib/i18n";
import { jaUglyStylePageCopy } from "./ugly-style.ja";
import { koUglyStylePageCopy } from "./ugly-style.ko";

type UglyStylePageCopy = {
  seoTitle: string;
  seoDescription: string;
  seoSocialDescription?: string;
  badge: string;
  title: string;
  body: string;
  runnerTitle: string;
  runnerBody: string;
  primaryKeyword: string;
  promptTitle: string;
  promptDescription: string;
  tryPrompt: string;
  chips: readonly string[];
  beforeLabel: string;
  afterLabel: string;
  styleRule: string;
  styleRuleBody: string;
  result: string;
  resultBody: string;
  viewExamples: string;
  examplesEyebrow: string;
  examplesTitle: string;
  examplesBody: string;
  howEyebrow: string;
  howTitle: string;
  steps: readonly (readonly [string, string, string])[];
  faqs: readonly (readonly [string, string])[];
  examples: readonly {
    title: string;
    note: string;
  }[];
  finalTitle: string;
  finalBody: string;
};

export const uglyStylePageCopy = {
  en: {
    seoTitle: "MS Paint Scribbles: Wedding Couple, Sneaker & Plant | Berryon",
    seoDescription:
      "Turn a photo into a deliberately clumsy MS Paint scribble — wedding couple, sneaker, or plant — then keep editing it on Berryon's canvas.",
    seoSocialDescription:
      "Photo to clumsy MS Paint scribble, still editable on the Berryon canvas.",
    badge: "Scribble generator",
    title: "Wedding couple, sneaker, and plant as clumsy MS Paint scribbles",
    body: "A wedding couple, a red sneaker with a camera, and a potted plant, redrawn from a photo as shaky MS Paint scribbles.",
    runnerTitle: "Generate the first scribble",
    runnerBody:
      "Upload a photo and redraw it as a deliberately bad MS Paint-style doodle without leaving this page.",
    primaryKeyword: "Clumsy scribble generator",
    promptTitle: "Clumsy Scribble MS Paint Redraw",
    promptDescription:
      "A GPT Image 2 prompt that turns a source photo into a clumsy, scribbly, low-effort MS Paint doodle.",
    tryPrompt: "Generate clumsy scribble",
    chips: ["Photo to doodle", "MS Paint-style redraw", "GPT Image-ready prompt"],
    beforeLabel: "SOURCE",
    afterLabel: "UGLY",
    styleRule: "STYLE RULE",
    styleRuleBody:
      "Preserve the idea of the subject, then make the execution look like it was drawn too fast with a mouse.",
    result: "RESULT",
    resultBody: "A shareable clumsy doodle that feels intentionally bad, not broken or random.",
    viewExamples: "View examples",
    examplesEyebrow: "CLUMSY SCRIBBLE EXAMPLES",
    examplesTitle: "The best clumsy scribbles still have direction.",
    examplesBody:
      "The look works when the source remains legible, the marks feel primitive, and the output avoids polished illustration. Bad taste is the point, but control is still required.",
    howEyebrow: "HOW TO PROMPT IT",
    howTitle: "Make it bad on purpose.",
    steps: [
      ["1", "Upload a clear source", "Pick a photo where the subject has a readable silhouette."],
      [
        "2",
        "Ask for clumsy execution",
        "Use words like clumsy, scribbly, pathetic, mouse-drawn, and old paint program.",
      ],
      [
        "3",
        "Preserve rough likeness",
        "Tell the model to keep the subject vaguely similar without making it polished.",
      ],
    ],
    faqs: [
      [
        "What is a clumsy scribble?",
        "A clumsy scribble is an intentionally awkward redraw: the subject stays recognizable, but the lines, fills, proportions, and mouse-drawn finish look amateur on purpose.",
      ],
      [
        "Is this the viral GPT Image MS Paint prompt?",
        "It follows the same idea: upload a source image, ask for a clumsy scribbly MS Paint-style redraw, and keep the result funny rather than polished.",
      ],
      [
        "Can I use it for profile pictures, pets, or product photos?",
        "Yes. Portraits, pets, simple objects, and product photos work well when the silhouette is clear and the rough redraw is the joke.",
      ],
      [
        "How is it different from a normal doodle filter?",
        "A normal doodle filter often makes clean line art. Clumsy Scribble aims for deliberately bad proportions, shaky outlines, flat fills, and awkward resemblance.",
      ],
      [
        "Can I use it as a random scribble generator or scribbly paint tool?",
        "Yes. Upload any clear photo to create a random-looking scribble image while keeping enough of the subject recognizable. The result is closer to awkward scribbly paint than polished line art.",
      ],
    ],
    examples: [
      {
        title: "Wedding couple scribble",
        note: "The wedding couple's gown, tuxedo, and formal pose stay readable while faces, hair, and hands turn into shaky mouse-drawn lines.",
      },
      {
        title: "Red sneaker and camera",
        note: "Wobbly perspective, uneven laces, crude fills, and misshapen edges keep the redraw obviously amateur.",
      },
      {
        title: "Potted plant scribble",
        note: "The plant stays recognizable, but the pot, leaves, and desk lines are intentionally rough and off.",
      },
    ],
    finalTitle: "Turn one photo into a controlled clumsy scribble.",
    finalBody:
      "Upload your source image, generate the first MS Paint-style doodle here, then continue the result in Canvas for variants and edits.",
  },
  "zh-CN": {
    seoTitle: "MS Paint 涂鸦：婚礼情侣、球鞋相机、盆栽 | Berryon",
    seoDescription:
      "把照片变成故意画得很拙劣的 MS Paint 涂鸦：婚礼情侣、红色球鞋与相机、盆栽，保留原始构图，生成后还能在 Berryon 画布继续编辑。",
    seoSocialDescription: "照片变拙劣 MS Paint 涂鸦，生成后可在 Berryon 画布继续编辑。",
    badge: "涂鸦生成器",
    title: "婚礼情侣、球鞋相机和盆栽，画成笨拙 MS Paint 涂鸦",
    body: "婚礼情侣、红色球鞋与相机、盆栽，从照片重绘成发抖的 MS Paint 涂鸦。",
    runnerTitle: "生成第一张笨拙涂鸦",
    runnerBody: "上传一张照片，直接在当前页面把它重绘成刻意粗糙的 MS Paint 风格涂鸦。",
    primaryKeyword: "笨拙涂鸦生成器",
    promptTitle: "Clumsy Scribble MS Paint 重绘",
    promptDescription: "把源照片变成笨拙、潦草、低完成度 MS Paint 涂鸦的 GPT Image 2 提示词。",
    tryPrompt: "生成笨拙涂鸦",
    chips: ["照片转涂鸦", "MS Paint 风格重绘", "适配 GPT Image 的提示词"],
    beforeLabel: "原图",
    afterLabel: "丑风格",
    styleRule: "风格规则",
    styleRuleBody: "保留主体的大概意思，但让执行看起来像是用鼠标画得太快。",
    result: "结果",
    resultBody: "一个适合分享的笨拙涂鸦，看起来是故意粗糙，而不是坏掉或随机。",
    viewExamples: "查看示例",
    examplesEyebrow: "笨拙涂鸦示例",
    examplesTitle: "最好的笨拙涂鸦仍然有方向。",
    examplesBody:
      "这种效果成立的前提是源图仍可识别，笔触显得原始，并且输出避免精致插画感。品味差是重点，但仍需要控制。",
    howEyebrow: "如何提示",
    howTitle: "有意把它做丑。",
    steps: [
      ["1", "上传清晰源图", "选择主体轮廓容易识别的照片。"],
      [
        "2",
        "要求笨拙执行",
        "使用 clumsy、scribbly、pathetic、mouse-drawn、old paint program 等词。",
      ],
      ["3", "保留粗略相似", "告诉模型让主体大致相似，但不要做得精致。"],
    ],
    faqs: [
      [
        "什么是 clumsy scribble / 笨拙涂鸦？",
        "它是一种故意笨拙的重绘：主体仍能认出，但线条、填色、比例和鼠标绘制感都显得业余。",
      ],
      [
        "这就是 GPT Image 的 MS Paint 涂鸦提示词吗？",
        "方向一致：上传源图，要求模型做 clumsy、scribbly、MS Paint 风格重绘，让结果好笑而不是精致。",
      ],
      [
        "头像、宠物、商品照片都能用吗？",
        "可以。人像、宠物、简单物品和商品图都适合，只要轮廓清楚，粗糙重绘本身就是笑点。",
      ],
      [
        "它和普通涂鸦滤镜有什么区别？",
        "普通滤镜经常追求干净线稿。笨拙涂鸦追求故意跑偏的比例、抖动轮廓、平涂色块和尴尬相似度。",
      ],
      [
        "它能当作随机涂鸦生成器或潦草绘画工具吗？",
        "可以。上传任意轮廓清晰的照片，就能生成看似随机的涂鸦，同时保留足够的主体特征。结果更像尴尬的潦草绘画，而不是精致线稿。",
      ],
    ],
    examples: [
      {
        title: "婚礼情侣涂鸦",
        note: "婚礼情侣的礼服、燕尾服和站姿还能认出，脸、头发和手被画成发抖的鼠标线条。",
      },
      {
        title: "红色球鞋与相机",
        note: "摇晃透视、不均匀鞋带、粗糙填色和变形边缘让重绘显得明显业余。",
      },
      {
        title: "盆栽涂鸦",
        note: "盆栽仍可认出，但花盆、叶片和桌面线条都故意粗糙跑偏。",
      },
    ],
    finalTitle: "把一张照片变成可控的笨拙涂鸦。",
    finalBody: "上传源图片，在当前页生成第一张 MS Paint 风格涂鸦，然后继续到画布里做变体和编辑。",
  },
  ja: jaUglyStylePageCopy,
  ko: koUglyStylePageCopy,
} as const satisfies Record<MarketingLocale, UglyStylePageCopy>;
