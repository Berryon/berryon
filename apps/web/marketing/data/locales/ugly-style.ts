import type { MarketingLocale } from "../../lib/i18n";
import { jaUglyStylePageCopy } from "./ugly-style.ja";
import { koUglyStylePageCopy } from "./ugly-style.ko";

type UglyStylePageCopy = {
  seoTitle: string;
  seoDescription: string;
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
    seoTitle: "Clumsy Scribble Generator | Turn Photos into MS Paint Doodles | Berryon",
    seoDescription:
      "Upload a photo and turn it into a deliberately clumsy, scribbly MS Paint-style doodle with shaky lines, awkward shapes, and a funny low-effort redraw look.",
    badge: "Clumsy scribble tool",
    title: "Clumsy Scribble Generator",
    body: "Upload a photo and redraw it as a deliberately bad MS Paint-style doodle: shaky mouse lines, awkward resemblance, rough shapes, and just enough structure to make the result funny.",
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
        title: "Mouse-drawn redraw",
        note: "Keeps the couple readable while making the anatomy, hair, and clothing feel awkwardly mouse-drawn.",
      },
      {
        title: "Awkward product objects",
        note: "Wobbly perspective, uneven laces, crude fills, and misshapen edges keep the redraw obviously amateur.",
      },
      {
        title: "Clumsy object redraw",
        note: "The plant stays recognizable, but the pot, leaves, and desk lines are intentionally rough and off.",
      },
    ],
    finalTitle: "Turn one photo into a controlled clumsy scribble.",
    finalBody:
      "Upload your source image, generate the first MS Paint-style doodle here, then continue the result in Canvas for variants and edits.",
  },
  "zh-CN": {
    seoTitle: "笨拙涂鸦生成器 | 把照片变成 MS Paint 涂鸦 | Berryon",
    seoDescription:
      "上传照片，把它变成故意笨拙、潦草、像鼠标画出来的 MS Paint 风格涂鸦，适合 clumsy scribble 和 GPT 图片涂鸦趋势。",
    badge: "Clumsy Scribble 工具",
    title: "笨拙涂鸦生成器",
    body: "上传一张照片，把它重绘成故意很差的 MS Paint 风格涂鸦：笨拙鼠标线条、尴尬相似度、粗糙形状，以及刚好能让结果好笑的结构。",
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
        title: "鼠标手绘重绘",
        note: "情侣仍然可识别，但人体、头发和服装都变得像笨拙鼠标画。",
      },
      {
        title: "尴尬商品物件",
        note: "摇晃透视、不均匀鞋带、粗糙填色和变形边缘让重绘显得明显业余。",
      },
      {
        title: "笨拙物体重绘",
        note: "植物仍可认出，但花盆、叶片和桌面线条都故意粗糙跑偏。",
      },
    ],
    finalTitle: "把一张照片变成可控的笨拙涂鸦。",
    finalBody: "上传源图片，在当前页生成第一张 MS Paint 风格涂鸦，然后继续到画布里做变体和编辑。",
  },
  ja: jaUglyStylePageCopy,
  ko: koUglyStylePageCopy,
} as const satisfies Record<MarketingLocale, UglyStylePageCopy>;
