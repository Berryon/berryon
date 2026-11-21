import type { MarketingLocale } from "../../lib/i18n";

export type KlingLongImageCopy = {
  title: string;
  description: string;
  h1: string;
  eyebrow: string;
  lede: string;
  facts: string;
  tryCta: string;
  examplesCta: string;
  heroAlt: string;
  heroCaption: string;
  stillNote: string;
  guideLink: string;
  originalLink: string;
  examplesTitle: string;
  productTitle: string;
  productBody: string;
  productAlt: string;
  productCaption: string;
  webpageTitle: string;
  webpageBody: string;
  webpageAlt: string;
  webpageCaption: string;
  fullLabel: string;
  cropLabel: string;
  generatorTitle: string;
  productPromptTitle: string;
  productPrompt: string;
  webpagePromptTitle: string;
  webpagePrompt: string;
  creditsTitle: string;
  creditsBody: string;
  creditsHeaders: readonly [string, string, string];
  creditLabels: readonly string[];
  howTitle: string;
  how: readonly string[];
  faqTitle: string;
  faqs: readonly (readonly [string, string])[];
  relatedTitle: string;
  related: readonly (readonly [string, string])[];
  sourcesTitle: string;
  sources: readonly string[];
};

const en: KlingLongImageCopy = {
  title: "Kling Image 4.0 Long Image for product pages | Berryon",
  description:
    "Make one tall product-detail or webpage image with Kling Image 4.0 Long Image. Product details need 1–3 photos. A webpage can add one style and one subject. 1K or 2K.",
  h1: "Kling Image 4.0 Long Image, for a product page or a webpage",
  eyebrow: "Kling Image · one tall image",
  lede: "Describe the page, attach the product or the references, and Kling Image 4.0 Long Image returns one complete image. It is a picture of a product-detail page or a webpage. It is not HTML, and it is not Kling 4.0 video.",
  facts: "Product details or webpage · 1K or 2K · one image · height follows the layout",
  tryCta: "Generate a long image",
  examplesCta: "See the guide examples",
  heroAlt:
    "Official Kling product photo of a red electric hot pot with gold handles, used as the reference for a product-detail long image",
  heroCaption:
    "Official product reference from the Kling Image 4.0 user guide. The published prompt is: “Generate an English e-commerce product page for a pot.” The pot is labeled Kling in that file.",
  stillNote: "Published by Kling AI. This is not a Berryon generation.",
  guideLink: "Open the Kling Image 4.0 user guide",
  originalLink: "Original file on Kling’s CDN",
  examplesTitle: "Two pages from the official guide",
  productTitle: "A product-detail page, one image tall",
  productBody:
    "Product-detail mode needs 1–3 photos of the product. Short is about 2–5 sections, medium about 6–10, and long about 11–18. Those are sections inside the one image, not extra files.",
  productAlt:
    "Official Kling long image of an English product-detail page for a red electric hot pot, from the hero through the feature sections",
  productCaption:
    "The guide’s product-detail example for that pot prompt. Kling’s file is 1800 × 24552. The picture here is a scaled copy of that file. Scroll the column to read it.",
  webpageTitle: "A webpage design, still one image",
  webpageBody:
    "Webpage mode does not take a length. You can send the prompt alone, or add one style image and one subject image. The result is still a single picture of the page, not a site you can publish as code.",
  webpageAlt:
    "Official Kling long image of an English ceramic-brand webpage, from the hero through the product and footer sections",
  webpageCaption:
    "The guide’s webpage example. The published prompt is: “Create an English-language e-commerce website for a ceramic manufacturer’s brand.” No reference images. Kling’s file is 2880 × 16380. The picture here is a scaled copy.",
  fullLabel: "Full long image",
  cropLabel: "Opening",
  generatorTitle: "Generate with Kling Image 4.0 Long Image",
  productPromptTitle: "Product details",
  productPrompt:
    "Design one English product-detail page for the product in the reference photos. Open with the product on a quiet surface, then show how it is used, the materials, and a short specification list. Use only facts that are visible or that I write here. Do not invent awards, prices, or measurements.",
  webpagePromptTitle: "Webpage",
  webpagePrompt:
    "Design one English webpage image for a small ceramic studio. Include a hero, a short collection, a materials note, and a footer. Keep the type large enough to read and the palette limited to clay, linen, and warm white.",
  creditsTitle: "What a run costs",
  creditsBody:
    "The quote is the same number the form shows before you submit. It includes the mode, the length when product details need one, the 1K or 2K tier, and every reference image. One reference is a small addition and can sit inside the same credit step.",
  creditsHeaders: ["Run", "References", "Credits"],
  creditLabels: [
    "Product details · short · 1K",
    "Product details · medium · 1K",
    "Product details · long · 2K",
    "Webpage · 1K",
    "Webpage · 2K",
  ],
  howTitle: "What you can set",
  how: [
    "Product details ask for 1–3 JPG or PNG photos of the product, each at least 300 px on both sides, 30 MB or smaller, and between 2:5 and 5:2. Choose short, medium, or long.",
    "A webpage sends no length. References are optional: at most one style image and one subject image. With one image, you choose which role it has.",
    "Resolution is 1K or 2K. Each request returns one image. There is no aspect ratio, quality tier, image count, or watermark control on this form.",
  ],
  faqTitle: "Questions",
  faqs: [
    [
      "Is this Kling 4.0 video?",
      "No. Kling 4.0 on Berryon is a separate video page, and Berryon does not generate that video model yet. This page runs kling-v4-long-image, Kling Image 4.0 Long Image.",
    ],
    [
      "What is the difference between product details and a webpage?",
      "Product details are an ecommerce long image. They require 1–3 product photos and a length: short, medium, or long. A webpage is a picture of a page layout. It does not use length. It can be prompt-only, or it can include one style image and one subject image.",
    ],
    [
      "Does it return HTML or a real webpage?",
      "No. Kling’s long-image API returns one image. The user manual says the call does not return HTML, webpage source, or separate section files. You can keep editing the picture on the canvas after it arrives.",
    ],
    [
      "Which sizes can I request?",
      "1K or 2K. Berryon does not send a width, height, aspect ratio, or quality tier. The image is one column and its height follows the layout. The guide files on this page are Kling’s published examples, not a promise of those exact pixel sizes from Berryon.",
    ],
    [
      "How long does it take, and what if it fails?",
      "A run can take several minutes. Berryon waits up to 20 minutes. Credits are reserved when you submit. If the task fails, or that window passes without a result, the reserved credits are returned. A result that arrives after the refund can still be delivered without a second charge. Disliking a finished image is not itself a refund.",
    ],
    [
      "How are credits calculated?",
      "The form quotes the run before you submit. The price follows the mode, the product-detail length, 1K or 2K, and each reference image. Webpage mode has no length in that quote.",
    ],
  ],
  relatedTitle: "Related",
  related: [
    ["Kling 4.0 video", "/kling-4-0"],
    ["Credit packs", "/pricing?tab=credits"],
  ],
  sourcesTitle: "Sources",
  sources: [
    "Kling long-image API",
    "Kling Image 4.0 user manual",
    "Kling Image 4.0 user guide",
    "Kling Image 4.0 launch note",
  ],
};

const zh: KlingLongImageCopy = {
  title: "可灵图像 4.0 长图：商品详情与网页 | Berryon",
  description:
    "用可灵图像 4.0 长图生成一张商品详情或网页长图。商品详情需要 1–3 张商品图，网页最多一张风格图和一张主体图。只有 1K 或 2K。",
  h1: "可灵图像 4.0 长图，做商品详情或网页",
  eyebrow: "可灵图像 · 一张长图",
  lede: "写好页面，附上商品或参考图，可灵图像 4.0 长图会交回一张完整的图。它是商品详情页或网页的画面，不是 HTML，也不是可灵 4.0 视频。",
  facts: "商品详情或网页 · 1K 或 2K · 每次一张 · 高度随版面变化",
  tryCta: "生成长图",
  examplesCta: "看官方示例",
  heroAlt: "可灵官方商品参考图：一台红色电热锅，带金色把手，用于商品详情长图",
  heroCaption:
    "可灵图像 4.0 用户指南里的官方商品参考图。指南给出的提示词是：“Generate an English e-commerce product page for a pot.” 锅身上的 Kling 字样来自这张官方文件。",
  stillNote: "由 Kling AI 发布。这不是 Berryon 的生成结果。",
  guideLink: "打开可灵图像 4.0 用户指南",
  originalLink: "可灵 CDN 上的原文件",
  examplesTitle: "用户指南里的两张长图",
  productTitle: "商品详情，是一张很长的图",
  productBody:
    "商品详情需要 1–3 张商品照片。短大约 2–5 个板块，中大约 6–10 个，长大约 11–18 个。板块都在同一张图里，不会另外交出多张图。",
  productAlt: "可灵官方长图：红色电热锅的英文商品详情页，从主视觉一直排到功能说明",
  productCaption:
    "指南里这口锅的商品详情示例。可灵公布的文件是 1800 × 24552。这里放的是按比例缩小的副本。向下滚动可以读完整张图。",
  webpageTitle: "网页设计，结果仍是一张图",
  webpageBody:
    "网页模式不发送长度。可以只写提示词，也可以各加一张风格图和一张主体图。交回来的仍是一张页面画面，不是可以当网站代码发布的文件。",
  webpageAlt: "可灵官方长图：一个陶瓷品牌的英文网页，从主视觉排到产品和页脚",
  webpageCaption:
    "指南里的网页示例。公布的提示词是：“Create an English-language e-commerce website for a ceramic manufacturer’s brand.” 没有参考图。可灵公布的文件是 2880 × 16380。这里放的是按比例缩小的副本。",
  fullLabel: "完整长图",
  cropLabel: "开头",
  generatorTitle: "用可灵图像 4.0 长图生成",
  productPromptTitle: "商品详情",
  productPrompt:
    "根据参考图里的商品，做一张英文商品详情长图。先把商品放在安静的台面上，再展示使用方式、材料和一份简短规格。只使用画面里能看见的事实，或我在这里写明的事实。不要编造奖项、价格或尺寸。",
  webpagePromptTitle: "网页",
  webpagePrompt:
    "为一个小型陶瓷工作室做一张英文网页长图。包含主视觉、一组器皿、一段材料说明和页脚。文字要大到能读，颜色限于陶土、亚麻和暖白。",
  creditsTitle: "一次生成要多少积分",
  creditsBody:
    "表里的数字和提交前表单上的报价是同一条计价。它包含模式、商品详情的长度、1K 或 2K，以及每一张参考图。一张参考图的加价很小，有时会落在同一个积分档里。",
  creditsHeaders: ["这一次", "参考图", "积分"],
  creditLabels: [
    "商品详情 · 短 · 1K",
    "商品详情 · 中 · 1K",
    "商品详情 · 长 · 2K",
    "网页 · 1K",
    "网页 · 2K",
  ],
  howTitle: "可以设置什么",
  how: [
    "商品详情需要 1–3 张商品的 JPG 或 PNG。每张两边至少 300 像素，不超过 30 MB，宽高比在 2:5 到 5:2 之间。长度选短、中或长。",
    "网页不发送长度。参考图可选，最多一张风格图和一张主体图。只有一张时，由你指定它是风格还是主体。",
    "分辨率只有 1K 或 2K。每次一张图。这个表单没有宽高比、质量档、张数或水印开关。",
  ],
  faqTitle: "问题",
  faqs: [
    [
      "这是可灵 4.0 视频吗？",
      "不是。Berryon 上的 Kling 4.0 是另一张视频页面，而且目前还不能用那个视频模型生成。这一页运行的是 kling-v4-long-image，即可灵图像 4.0 长图。",
    ],
    [
      "商品详情和网页有什么不同？",
      "商品详情是电商长图，必须有 1–3 张商品图，并选择短、中或长。网页是一张页面版面。它不使用长度，可以只有提示词，也可以加上一张风格图和一张主体图。",
    ],
    [
      "会返回 HTML 或一个真的网页吗？",
      "不会。可灵长图接口返回的是一张图。用户手册写明，这次调用不返回 HTML、网页源码或拆开的板块文件。图生成之后，可以拿到画布上继续改。",
    ],
    [
      "可以选哪些尺寸？",
      "只有 1K 或 2K。Berryon 不发送宽度、高度、宽高比或质量档。画面是一列，高度跟着版面走。本页的指南文件是可灵公布的示例，不是 Berryon 会按这些精确像素交付的承诺。",
    ],
    [
      "要等多久？失败了积分怎么办？",
      "一次生成可能要几分钟。Berryon 最多等待 20 分钟。提交时会先冻结积分。任务失败，或超过这个时间还没有结果，冻结的积分会退回。退回之后如果结果晚到，仍可以交付，不会再扣一次。仅仅是不满意一张已经完成的图，本身不是退款理由。",
    ],
    [
      "积分怎么算？",
      "提交前，表单会给出这一次的报价。价格取决于模式、商品详情的长度、1K 或 2K，以及每一张参考图。网页模式的报价里没有长度。",
    ],
  ],
  relatedTitle: "相关",
  related: [
    ["可灵 4.0 视频", "/kling-4-0"],
    ["积分包", "/pricing?tab=credits"],
  ],
  sourcesTitle: "来源",
  sources: [
    "可灵长图接口",
    "可灵图像 4.0 用户手册",
    "可灵图像 4.0 用户指南",
    "可灵图像 4.0 发布说明",
  ],
};

export function getKlingLongImageCopy(locale: MarketingLocale) {
  if (locale === "zh-CN") return zh;
  return en;
}
