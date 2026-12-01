import type { MarketingLocale } from "../lib/i18n";

export const IMAGE_TO_IMAGE_ROUTE = "/image-to-image";
export const IMAGE_TO_IMAGE_LOCALES = ["en", "zh-CN"] as const;
export type ImageToImageLocale = (typeof IMAGE_TO_IMAGE_LOCALES)[number];

export type ImageToImageItem = {
  href: string;
  label: string;
  body: string;
  badge?: string;
  beforeSrc?: string;
  afterSrc?: string;
};

export type ImageToImageGroup = {
  id: string;
  eyebrow: string;
  title: string;
  body: string;
  items: readonly ImageToImageItem[];
};

export type ImageToImageCopy = {
  seoTitle: string;
  seoDescription: string;
  eyebrow: string;
  title: string;
  lead: string;
  primaryCta: string;
  secondaryCta: string;
  allToolsLabel: string;
  beforeLabel: string;
  afterLabel: string;
  openToolLabel: string;
  groups: readonly ImageToImageGroup[];
  modelTableTitle: string;
  modelTableLead: string;
  modelTableHeaders: readonly [string, string, string, string];
  modelTableRows: readonly {
    model: string;
    href: string;
    bestFor: string;
    references: string;
    tradeoff: string;
  }[];
  faqTitle: string;
  faqs: readonly { question: string; answer: string }[];
};

const enCopy: ImageToImageCopy = {
  seoTitle: "Image to Image AI: Edit, Restyle & Restore Photos | Berryon",
  seoDescription:
    "Start from one photo instead of a blank prompt. Compare Berryon's image-to-image workflows: product photography, old photo restoration, portrait filters, print styles, and multi-reference models.",
  eyebrow: "IMAGE TO IMAGE AI · WORKFLOW HUB",
  title: "Image to Image AI, organized by the job you need done",
  lead: "Upload one source photo and choose the right path: keep a product or face locked while changing lighting and scene, restore damaged prints, restyle into woodcut or silkscreen, or run multi-round edits on an infinite canvas.",
  primaryCta: "Open the canvas",
  secondaryCta: "Browse all tools",
  allToolsLabel: "All tools",
  beforeLabel: "Before",
  afterLabel: "After",
  openToolLabel: "Open tool",
  groups: [
    {
      id: "commercial-editing",
      eyebrow: "01 · COMMERCIAL & PRODUCT EDITING",
      title: "Keep the product intact, change the studio",
      body: "Use reference-locked image-to-image editing for e-commerce listings, packaging cleanups, and layered ad layouts without rebuilding the product from scratch.",
      items: [
        {
          href: "/ai-product-photography",
          label: "AI Product Photography",
          badge: "New",
          body: "Turn one phone photo of your product into clean studio white-background or lifestyle scenes while keeping packaging text and silhouette intact.",
        },
        {
          href: "/ai-background-remover",
          label: "AI Background Remover",
          body: "Isolate products, people, or objects onto transparent cutouts with crisp hair and packaging edges.",
        },
        {
          href: "/ai-image-upscaler",
          label: "AI Image Upscaler",
          body: "Sharpen low-resolution product shots and compressed photos for storefronts and print.",
        },
        {
          href: "/image-layer-separator",
          label: "Image Layer Separator",
          body: "Split a flat graphic or ad into editable foreground, subject, and background layers.",
        },
        {
          href: "/ai-watermark-remover",
          label: "AI Watermark Remover",
          body: "Clean temporary review stamps, timestamps, and proof overlays you own permission to remove.",
        },
        {
          href: "/bria-ad-delayer",
          label: "Bria AD Delayer",
          body: "Decompose finished campaign posters and ads into movable layer stacks for fast localization.",
        },
      ],
    },
    {
      id: "restoration-and-filters",
      eyebrow: "02 · RESTORATION & PORTRAIT FILTERS",
      title: "Restore old photos or preview single-change portrait edits",
      body: "Focused single-intent image-to-image tools where identity, pose, and framing stay anchored while one variable changes.",
      items: [
        {
          href: "/photo-restoration",
          label: "AI Photo Restoration",
          badge: "New",
          body: "Repair creases, scratches, blur, and fading on old family photographs without inventing new faces.",
        },
        {
          href: "/animate-old-photos",
          label: "Animate Old Photos",
          body: "Pair restoration with subtle 4-second vertical motion to bring a cherished family print to life.",
          afterSrc: "/animate-old-photos/mother-blink-poster.webp",
        },
        {
          href: "/buzz-cut-filter",
          label: "Buzz Cut Filter",
          body: "Preview a 3–5 mm buzz cut on an adult portrait while keeping the same face, lighting, and outfit.",
          beforeSrc: "/filter-examples/source-01.webp",
          afterSrc: "/buzz-cut-filter/result-01.webp",
        },
        {
          href: "/bald-filter",
          label: "Bald Filter",
          body: "Test a clean bald look from one clear adult portrait without changing expression or background.",
          beforeSrc: "/filter-examples/source-01.webp",
          afterSrc: "/bald-filter/result-01.webp",
        },
        {
          href: "/ai-age-filter",
          label: "AI Age Filter",
          body: "Preview younger or older portrait variations while preserving recognizable facial identity.",
        },
        {
          href: "/big-head-photo-maker",
          label: "Big Head Photo Maker",
          body: "Turn a full-body snapshot into a playful oversized-head caricature while keeping the outfit and scene.",
        },
      ],
    },
    {
      id: "craft-print-styles",
      eyebrow: "03 · PRINTMAKING & GRAPHIC STYLES",
      title: "Restyle one photo into a tactile print or editorial medium",
      body: "Each tool applies a dedicated server-tuned prompt so you get authentic ink, paper grain, and silhouette clarity without prompt engineering.",
      items: [
        {
          href: "/ai-woodcut-generator",
          label: "AI Woodcut Generator",
          body: "Carve a photograph into stark high-contrast relief ink and chiseled woodblock grain.",
          beforeSrc: "/woodcut/lighthouse-original.webp",
          afterSrc: "/woodcut/lighthouse-after.webp",
        },
        {
          href: "/ai-silkscreen-generator",
          label: "AI Silkscreen Generator",
          body: "Posterize any photo into 2–4 flat matte spot-color screen-print inks on cotton stock.",
          beforeSrc: "/silkscreen/camera-original.webp",
          afterSrc: "/silkscreen/camera-after.webp",
        },
        {
          href: "/ai-dreamcore-generator",
          label: "AI Dreamcore Generator",
          body: "Re-grade an everyday place into faded 1970s pastel 35mm film with one quiet surreal detail.",
          beforeSrc: "/design-tools/dreamcore-source.webp",
          afterSrc: "/design-tools/dreamcore-result.webp",
        },
        {
          href: "/ai-cyanotype-generator",
          label: "AI Cyanotype Generator",
          body: "Convert photos into Prussian-blue sun prints with organic brush-edge watercolor paper wash.",
        },
        {
          href: "/ai-linocut-generator",
          label: "AI Linocut Generator",
          body: "Bold linoleum block prints with smooth carved shapes and matte charcoal-on-cream ink.",
        },
        {
          href: "/ai-risograph-generator",
          label: "AI Risograph Generator",
          body: "Translucent fluorescent spot inks, stochastic grain, and authentic 1–2 mm registration shift.",
        },
        {
          href: "/ai-stipple-generator",
          label: "AI Stipple Generator",
          body: "Hand-inked archival dot engraving that builds light and shadow from point density alone.",
        },
        {
          href: "/styles",
          label: "Explore All 20+ Photo Styles",
          body: "Compare anime, comic, claymation, etching, oil painting, pastel crayon, and cut-paper collage side by side.",
        },
      ],
    },
    {
      id: "models-and-consistency",
      eyebrow: "04 · MULTI-REFERENCE MODELS & CHARACTER CONSISTENCY",
      title: "Run multi-round edits and keep characters locked across scenes",
      body: "When one-click presets are not enough, route directly to a frontier image-to-image model or build a reusable character sheet on the canvas.",
      items: [
        {
          href: "/seedream-5-5",
          label: "Seedream 5.5",
          body: "Built for multi-round image editing and sharper packaging or poster typography without drift.",
          afterSrc: "/seedream-5-5/edit-round-2.webp",
        },
        {
          href: "/ai-character-sheet-generator",
          label: "AI Character Sheet Generator",
          body: "Turn one character or mascot image into consistent multi-view turnaround sheets for reuse.",
          afterSrc: "/character-sheet-examples/brand-mascot.webp",
        },
        {
          href: "/gpt-image-2-6",
          label: "GPT Image 2.6",
          body: "High-control editing up to 4K with multi-reference inputs for complex composition changes.",
        },
        {
          href: "/nano-banana-2",
          label: "Nano Banana 2",
          body: "Fast iterative image editing and clean text rendering for social graphics and quick concepts.",
        },
        {
          href: "/sketch-to-image",
          label: "Sketch to Image",
          body: "Turn rough line drawings, wireframes, or marker sketches into finished rendered visuals.",
        },
        {
          href: "/image-to-prompt",
          label: "Image to Prompt",
          body: "Inspect an existing reference image and extract a structured prompt you can reuse or tweak.",
        },
      ],
    },
  ],
  modelTableTitle: "Which image-to-image model should you pick?",
  modelTableLead:
    "All four models run inside Berryon on one credit balance. Pick based on how tightly the source image must stay locked.",
  modelTableHeaders: ["Model", "Best image-to-image job", "Reference strength", "Watch out for"],
  modelTableRows: [
    {
      model: "Seedream 5.5",
      href: "/seedream-5-5",
      bestFor: "Multi-round product edits, studio relighting, preserving label typography",
      references: "High structural and text stability across consecutive rounds",
      tradeoff: "Slightly more conservative when you want wild artistic distortion",
    },
    {
      model: "GPT Image 2.5 / 2.6",
      href: "/gpt-image-2-6",
      bestFor:
        "Complex instruction following, print styles, portrait filters, multi-reference compositing",
      references: "Strong semantic adherence to preservation clauses and style rules",
      tradeoff: "Fine printed micro-text can still shift if not explicitly locked",
    },
    {
      model: "Nano Banana 2",
      href: "/nano-banana-2",
      bestFor: "Fast ideation, clean marketing graphics, quick scene swaps",
      references: "Fast turnaround for comparing several directions side by side",
      tradeoff: "Use Seedream 5.5 or high-quality mode for final print-scale outputs",
    },
    {
      model: "Kling Image 4.0",
      href: "/kling-image-4-0",
      bestFor: "Tall vertical infographics, narrative strips, stylized posters",
      references: "Strong layout control on non-standard aspect ratios",
      tradeoff: "Overkill for simple background cleanup or square studio photos",
    },
  ],
  faqTitle: "Image to image AI FAQ",
  faqs: [
    {
      question: "What is the difference between image-to-image AI and text-to-image?",
      answer:
        "Text-to-image invents an image from scratch using only words. Image-to-image starts with your uploaded photograph, sketch, or product shot so the model preserves the subject's identity, layout, or packaging while changing style, lighting, background, or damage.",
    },
    {
      question: "Which tool should I start with if I have a product photo?",
      answer:
        "Start with AI Product Photography for studio white-background or lifestyle scenes, or open Seedream 5.5 on the Berryon canvas when you want to edit the same product across multiple angles and add editable headline layers.",
    },
    {
      question: "Can I restore an old photo and then animate it?",
      answer:
        "Yes. Clean scratches, blur, and fading first with AI Photo Restoration, download or send the restored image to the canvas, and then run Animate Old Photos to generate a subtle four-second clip.",
    },
    {
      question: "Do I need to write long prompts for every image-to-image tool?",
      answer:
        "No. Dedicated Berryon tools—such as Woodcut, Silkscreen, Cyanotype, Dreamcore, Bald Filter, and Photo Restoration—use tuned internal instructions so you only upload a photo and click generate. Model pages and the canvas give you full prompt control when you want it.",
    },
  ],
};

const zhCopy: ImageToImageCopy = {
  seoTitle: "AI 图生图工具合集：商拍、老照片修复、滤镜与版画风格 | Berryon",
  seoDescription:
    "从一张参考图出发，而不是从空白提示词硬写。按任务挑选 Berryon 图生图工作流：AI 商品摄影、老照片修复、人像滤镜、版画风格转换与多轮一致性模型。",
  eyebrow: "AI 图生图 · 任务导航",
  title: "AI 图生图，按你要完成的任务直接选入口",
  lead: "上传一张原图，直达最匹配的工作流：锁住商品外观换影棚光影、修复折痕发黄的老照片、转成木刻或丝网版画，或在无限画布上用 Seedream 5.5 做多轮可控修改。",
  primaryCta: "打开无限画布",
  secondaryCta: "浏览全部工具",
  allToolsLabel: "全部工具",
  beforeLabel: "原图",
  afterLabel: "效果",
  openToolLabel: "进入工具",
  groups: [
    {
      id: "commercial-editing",
      eyebrow: "01 · 电商商拍与商业修图",
      title: "锁住商品主体与包装文字，替换影棚和场景",
      body: "面向电商主图、详情页和广告素材的参考图编辑：尽量保持商品外形和标签可读，只重构背景、光影和分层。",
      items: [
        {
          href: "/ai-product-photography",
          label: "AI 商品摄影",
          badge: "新上线",
          body: "上传一张手机实拍商品图，生成电商白底棚拍图或自然光场景图，保留包装文字与结构比例。",
        },
        {
          href: "/ai-background-remover",
          label: "AI 背景移除",
          body: "精准抠出商品、人像或主体，输出干净的透明底图片。",
        },
        {
          href: "/ai-image-upscaler",
          label: "图片高清修复",
          body: "提升模糊商品图与压缩图片的清晰度，适配店铺详情页和印刷。",
        },
        {
          href: "/image-layer-separator",
          label: "图片图层分离",
          body: "把成图拆分成可独立移动的前景、主体和背景层。",
        },
        {
          href: "/ai-watermark-remover",
          label: "AI 水印移除",
          body: "清理你有编辑权限的临时审稿印记、时间戳与预览角标。",
        },
        {
          href: "/bria-ad-delayer",
          label: "Bria 广告拆层",
          body: "将成品广告海报拆分为可编辑图层，便于快速改版和多语言替换。",
        },
      ],
    },
    {
      id: "restoration-and-filters",
      eyebrow: "02 · 老照片修复与单意图人像滤镜",
      title: "修旧如新，或只改一个变量预览人像效果",
      body: "保持人物身份、表情、构图和背景稳定，专注于单一可控变化。",
      items: [
        {
          href: "/photo-restoration",
          label: "AI 老照片修复",
          badge: "新上线",
          body: "去除折痕、划痕、泛黄与模糊，尽量还原人物原本样貌而不胡乱换脸。",
        },
        {
          href: "/animate-old-photos",
          label: "老照片动起来",
          body: "修复完成后接上 4 秒轻微动态（眨眼、浅笑），让珍贵家庭旧照鲜活起来。",
          afterSrc: "/animate-old-photos/mother-blink-poster.webp",
        },
        {
          href: "/buzz-cut-filter",
          label: "寸头滤镜",
          body: "基于清晰成人照片预览 3–5mm 寸头效果，保留五官、穿着与背景。",
          beforeSrc: "/filter-examples/source-01.webp",
          afterSrc: "/buzz-cut-filter/result-01.webp",
        },
        {
          href: "/bald-filter",
          label: "光头滤镜",
          body: "保持同一人物与拍摄光线，一键预览光头造型。",
          beforeSrc: "/filter-examples/source-01.webp",
          afterSrc: "/bald-filter/result-01.webp",
        },
        {
          href: "/ai-age-filter",
          label: "AI 年龄滤镜",
          body: "保持可辨识的面部特征，预览更年轻或更年长的肖像变化。",
        },
        {
          href: "/big-head-photo-maker",
          label: "大头小身照片生成器",
          body: "保留原图服装与场景，生成趣味大头小身风格照片。",
        },
      ],
    },
    {
      id: "craft-print-styles",
      eyebrow: "03 · 版画与平面风格重绘",
      title: "把普通照片变成有真实纸张和油墨质感的版画",
      body: "无需自己写复杂提示词，每个风格页都内置针对构图、纸纹与套色偏移调校过的专用指令。",
      items: [
        {
          href: "/ai-woodcut-generator",
          label: "AI 木刻版画生成器",
          body: "高对比度黑墨与手工刻刀纹理，保留主体轮廓与层次。",
          beforeSrc: "/woodcut/lighthouse-original.webp",
          afterSrc: "/woodcut/lighthouse-after.webp",
        },
        {
          href: "/ai-silkscreen-generator",
          label: "AI 丝网印刷生成器",
          body: "2–4 色平涂专色油墨与轻微套印错位，呈现波普丝印海报质感。",
          beforeSrc: "/silkscreen/camera-original.webp",
          afterSrc: "/silkscreen/camera-after.webp",
        },
        {
          href: "/ai-dreamcore-generator",
          label: "AI 梦核图像生成器",
          body: "将日常场景转为褪色胶片粉彩色调，并自然融入一个安静的超现实细节。",
          beforeSrc: "/design-tools/dreamcore-source.webp",
          afterSrc: "/design-tools/dreamcore-result.webp",
        },
        {
          href: "/ai-cyanotype-generator",
          label: "AI 蓝晒生成器",
          body: "19 世纪普鲁士蓝日光显影质感与手工水彩纸边缘。",
        },
        {
          href: "/ai-linocut-generator",
          label: "AI 油毡版画生成器",
          body: "利落圆润的刻痕与哑光炭黑套色，适合插画与封面。",
        },
        {
          href: "/ai-risograph-generator",
          label: "AI 孔版印刷（Risograph）",
          body: "荧光专色叠印颗粒与真实 1–2mm 印刷错位。",
        },
        {
          href: "/ai-stipple-generator",
          label: "AI 点绘生成器",
          body: "纯靠墨点密度塑造明暗体积的复古点刻版画。",
        },
        {
          href: "/styles",
          label: "查看全部 20+ 种照片风格",
          body: "横向对比动漫、美漫、黏土动画、铜版蚀刻、油画、粉彩蜡笔与极简拼贴。",
        },
      ],
    },
    {
      id: "models-and-consistency",
      eyebrow: "04 · 多参考图模型与角色一致性",
      title: "需要更高自由度时，直接调用前沿图生图模型",
      body: "在独立模型页或 Berryon 无限画布中自由控制提示词、多张参考图和版本对比。",
      items: [
        {
          href: "/seedream-5-5",
          label: "Seedream 5.5",
          body: "擅长多轮连续修改与更清晰的中英文排版文字，画面不易跑偏。",
          afterSrc: "/seedream-5-5/edit-round-2.webp",
        },
        {
          href: "/ai-character-sheet-generator",
          label: "AI 角色设定表生成器",
          body: "从一张角色或品牌吉祥物图生成多视角三视图，方便跨场景复用。",
          afterSrc: "/character-sheet-examples/brand-mascot.webp",
        },
        {
          href: "/gpt-image-2-6",
          label: "GPT Image 2.6",
          body: "支持最高 4K 与多参考图合成，适合复杂语义指令编辑。",
        },
        {
          href: "/nano-banana-2",
          label: "Nano Banana 2",
          body: "快速迭代与干净的社媒图文排版，适合快速试方向。",
        },
        {
          href: "/sketch-to-image",
          label: "草图生成图片",
          body: "把线稿、产品手绘或线框图直接渲染为完整视觉稿。",
        },
        {
          href: "/image-to-prompt",
          label: "图片转提示词",
          body: "反推参考图的结构化提示词，方便复用或微调。",
        },
      ],
    },
  ],
  modelTableTitle: "不同图生图任务该选哪个模型？",
  modelTableLead: "所有模型共用同一套 Berryon 积分体系，按你对原图还原度和修改幅度的要求选择即可。",
  modelTableHeaders: ["模型", "最擅长的图生图任务", "参考图保持能力", "使用注意点"],
  modelTableRows: [
    {
      model: "Seedream 5.5",
      href: "/seedream-5-5",
      bestFor: "电商商拍换景、多轮连续改图、保留包装与海报文字",
      references: "连续多轮修改下结构和文字稳定性高",
      tradeoff: "想要极度夸张的风格变形时偏克制",
    },
    {
      model: "GPT Image 2.5 / 2.6",
      href: "/gpt-image-2-6",
      bestFor: "复杂语义指令、版画风格重绘、单变量人像滤镜、多图合成",
      references: "对“只改局部、保留其余”的约束理解很强",
      tradeoff: "极小号印刷文字仍需生成后人工核对",
    },
    {
      model: "Nano Banana 2",
      href: "/nano-banana-2",
      bestFor: "快速出方案、社媒配图改版、轻量换景",
      references: "出图快，适合画布上一次横向对比多个方向",
      tradeoff: "定稿商拍或高精细印刷建议切回 Seedream 5.5",
    },
    {
      model: "可灵图像 4.0",
      href: "/kling-image-4-0",
      bestFor: "超长竖版信息图、分镜条漫与特种画幅海报",
      references: "非标准画幅下的排版结构控制优秀",
      tradeoff: "普通方图抠图或常规商拍无需用长图模式",
    },
  ],
  faqTitle: "AI 图生图常见问题",
  faqs: [
    {
      question: "AI 图生图和文生图有什么区别？",
      answer:
        "文生图只靠文字凭空生成画面；图生图则以你上传的实拍图、草图或商品图为锚点，在保留主体身份、商品结构或构图的前提下，定向修改背景、光线、画风或修复破损。",
    },
    {
      question: "做电商商品图应该从哪个入口开始？",
      answer:
        "需要快速出白底棚拍图或场景图时，直接用「AI 商品摄影」；如果需要同一商品多角度连拍并叠加可编辑标题文案，建议直接进 Berryon 画布配合 Seedream 5.5 使用。",
    },
    {
      question: "老照片修复完可以直接让它动起来吗？",
      answer:
        "可以。先用「AI 老照片修复」清理折痕、划痕和模糊，再将修复好的清晰图片传到「老照片动起来」，即可生成 4 秒自然眨眼与微表情短视频。",
    },
    {
      question: "每个图生图工具都需要自己写英文提示词吗？",
      answer:
        "不需要。木刻、丝网、蓝晒、梦核、光头/寸头滤镜、AI 商品摄影和老照片修复都内置了针对性调校的指令，上传原图即可直接生成；需要深度自定义时再进入模型页或画布。",
    },
  ],
};

export function getImageToImageCopy(locale: MarketingLocale): ImageToImageCopy {
  return locale === "zh-CN" ? zhCopy : enCopy;
}
