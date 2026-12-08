import type { MarketingLocale } from "../../lib/i18n";
import { enHomeHero, zhCnHomeHero } from "./home-hero";
import { productListingMeta } from "./listing-meta";
import { jaPageCopy } from "./pages.ja";
import { koPageCopy } from "./pages.ko";

export const pageCopy = {
  en: {
    home: {
      seo: productListingMeta.en,
      hero: enHomeHero,
      faqTitle: "Before you start.",
      faqs: [
        {
          question: "What is Berryon used for?",
          answer:
            "Berryon combines an AI canvas with a design agent for brand and ecommerce visuals. Bring a product reference, generate images with your agent, then compare and refine the results in the same workspace.",
        },
        {
          question: "Which Berryon page should I start with?",
          answer:
            "Start with GPT Image 2 for structured images, Nano Banana 2 for fast image iteration, Seedance 2.0 for motion tests, or the prompt library for reusable briefs.",
        },
        {
          question: "Does Berryon include browser-only image tools?",
          answer:
            "Yes. Free image tools cover batch crop, resize, compress, format conversion, metadata removal, and image splitting without uploading files.",
        },
      ],
    },
    changelog: {
      seo: {
        title: "Berryon Changelog | Product Updates and Model Launches",
        description:
          "Follow Berryon's latest AI creative canvas updates, model launches, image tools, video features, and product improvements.",
      },
      jsonLdName: "Berryon changelog",
      jsonLdDescription: "Product updates and model launches for Berryon's AI creative canvas.",
      eyebrow: "PRODUCT UPDATES",
      title: "What's new",
      body: "Product updates, model launches, utility tools, and product changes for Berryon's AI creative canvas.",
      cta: "Open canvas",
      empty: "No updates yet. Check back soon.",
      permalinkLabel: "Copy link to {version}",
      permalinkCopied: "Link copied",
    },
    imageTools: {
      seo: {
        title: "Free Image Tools: Long Image Slicer and Format Converter | Berryon",
        description:
          "Slice long images, add cut lines, and convert PNG, JPG, or WebP files locally in your browser before moving into Berryon's creative canvas.",
      },
      eyebrow: "FREE IMAGE TOOLS",
      title: "Long Image Slicer and Format Converter",
      body: "Process images locally in your browser. Slice tall screenshots into clean parts, add manual cut lines, or convert between PNG, JPG, and WebP before opening the full Berryon canvas.",
      asideEyebrow: "LOCAL FIRST",
      rows: [
        ["Files", "Stay in browser"],
        ["Output", "PNG, JPG, WebP"],
        ["Next step", "Open canvas"],
      ],
    },
    prompts: {
      index: {
        seoTitle: "Copy-Ready GPT Image 2 Prompts | Berryon",
        seoDescription:
          "Copy-ready prompts for GPT Image 2: field-watch packshot, analog desk, exploded dive watch, and fog-overpass poster. Motion tests use Seedance 2.0.",
        eyebrow: "Prompt library",
        title: "Copy-ready AI image prompts for GPT Image 2.",
        body: "Open a still and copy its prompt. The field-watch packshot, analog desk, exploded dive watch, and fog-overpass poster were run with GPT Image 2. The cherry racing sneaker still was run with Nano Banana 2. Canvas motion tests use Seedance 2.0.",
        proofCaption: "Open a still",
        proof: {
          watch: "Field-watch packshot",
          sneakers: "Cherry racing sneakers",
          desk: "Analog desk",
          exploded: "Exploded dive watch",
          poster: "Fog-overpass poster",
        },
        relatedLabel: "Related tools",
        relatedGptImage2: "GPT Image 2",
        relatedNanoBanana2: "Nano Banana 2",
        relatedSeedance20: "Seedance 2.0 motion",
        relatedSeedance25: "Seedance 2.5",
        guideCta: "How to write a GPT Image prompt",
        browseCta: "Browse all prompts",
        categories: "CATEGORIES",
        all: "All",
        showingAll: "Showing all",
        showing: "Showing",
        prompts: "prompts",
        faqTitle: "How to write a GPT Image prompt",
        faqs: [
          {
            question: "What are these prompts?",
            answer:
              "Copy-ready briefs for stills and short motion tests on Berryon. The field-watch packshot, analog desk, exploded dive watch, and fog-overpass poster were run with GPT Image 2. The cherry racing sneaker still was run with Nano Banana 2. Motion prompts in the library use Seedance 2.0.",
          },
          {
            question: "How do you write a GPT Image prompt?",
            answer:
              "Name the deliverable, the subject and its materials, then the light, surface, and crop. The field-watch prompt specifies a brushed steel case, cream dial, navy nylon strap, water droplets on the lugs, wet dark stone, a brass flashlight, controlled rim light, and a luxury ecommerce crop. It also tells the model to leave out logos, watermarks, and extra text.",
          },
          {
            question: "How is the exploded dive-watch prompt built?",
            answer:
              "The Harbor 300 prompt names an original mechanical dive watch and the parts that float apart: steel case, ceramic bezel, sapphire crystal, gilt rotor, balance wheel, mainspring barrel, and rubber strap. It asks for thin leader lines, short labels, a charcoal linen backdrop, and a museum spotlight.",
          },
          {
            question: "Where do I generate with these models?",
            answer:
              "Open GPT Image 2 for campaign stills, Nano Banana 2 for product stills such as the cherry racing sneaker, and Seedance 2.0 for motion tests. Copy a prompt on this page, then open it in the canvas.",
          },
        ],
      },
    },
  },
  "zh-CN": {
    home: {
      seo: productListingMeta["zh-CN"],
      hero: zhCnHomeHero,
      faqTitle: "开始之前。",
      faqs: [
        {
          question: "Berryon 主要用来做什么？",
          answer:
            "Berryon 将 AI 创作画布与设计 Agent 融合，用于制作品牌与电商视觉。提供产品参考图，和 Agent 一起生成图片，再在同一工作区比较结果、继续修改。",
        },
        {
          question: "应该从哪个 Berryon 页面开始？",
          answer:
            "结构化图片从 GPT Image 2 开始，快速图片方向从 Nano Banana 2 开始，动效测试从 Seedance 2.0 开始，复用 brief 则从提示词库开始。",
        },
        {
          question: "Berryon 有浏览器本地图片工具吗？",
          answer:
            "有。免费图片工具支持批量裁切、调整尺寸、压缩、格式转换、移除元数据和图片切分，不需要上传文件。",
        },
      ],
    },
    changelog: {
      seo: {
        title: "Berryon 更新日志 | 产品更新和模型上线",
        description:
          "查看 Berryon 产品更新日志：记录最新 AI 创意画布能力、前沿图片与视频模型上线、在线图像处理工具发布以及工作流与性能改进详情。",
      },
      jsonLdName: "Berryon 更新日志",
      jsonLdDescription: "Berryon AI 创意画布的产品更新和模型上线。",
      eyebrow: "产品更新",
      title: "最新变化",
      body: "Berryon AI 创意画布的产品更新、模型上线、实用工具和产品变化。",
      cta: "打开画布",
      empty: "暂时还没有更新。请稍后再来查看。",
      permalinkLabel: "复制 {version} 更新链接",
      permalinkCopied: "链接已复制",
    },
    imageTools: {
      seo: {
        title: "免费图片工具：长图切片和格式转换 | Berryon",
        description:
          "在浏览器本地切分长图、添加切线，并在进入 Berryon 创意画布前转换 PNG、JPG 或 WebP 文件。",
      },
      eyebrow: "免费图片工具",
      title: "长图切片和格式转换",
      body: "在浏览器本地处理图片。把长截图切成整洁片段，添加手动切线，或在打开完整 Berryon 画布前转换 PNG、JPG 和 WebP。",
      asideEyebrow: "本地优先",
      rows: [
        ["文件", "留在浏览器"],
        ["输出", "PNG、JPG、WebP"],
        ["下一步", "打开画布"],
      ],
    },
    prompts: {
      index: {
        seoTitle: "可复制的 GPT Image 2 图片提示词 | Berryon",
        seoDescription:
          "可直接复制的 AI 图片提示词：野战表商品图、胶片桌面、爆炸潜水表、雾天天桥海报，由 GPT Image 2 生成。动效测试使用 Seedance 2.0。",
        eyebrow: "提示词库",
        title: "可复制的 GPT Image 2 AI 图片提示词。",
        body: "点开静帧即可复制对应提示词。野战表商品图、胶片桌面、爆炸潜水表和雾天天桥海报使用 GPT Image 2。樱桃红赛车鞋静帧使用香蕉2（Nano Banana 2）。画布动效测试使用 Seedance 2.0。",
        proofCaption: "打开一张静帧",
        proof: {
          watch: "野战表商品图",
          sneakers: "樱桃红赛车鞋",
          desk: "胶片桌面",
          exploded: "爆炸潜水表",
          poster: "雾天天桥海报",
        },
        relatedLabel: "相关工具",
        relatedGptImage2: "GPT Image 2",
        relatedNanoBanana2: "香蕉2",
        relatedSeedance20: "Seedance 2.0 动效",
        relatedSeedance25: "Seedance 2.5",
        guideCta: "如何写 GPT Image 提示词",
        browseCta: "浏览全部提示词",
        categories: "分类",
        all: "全部",
        showingAll: "显示全部",
        showing: "显示",
        prompts: "条提示词",
        faqTitle: "如何写 GPT Image 提示词",
        faqs: [
          {
            question: "这些提示词是什么？",
            answer:
              "可直接复制的静帧和短动效 brief，都在 Berryon 上跑过。野战表商品图、胶片桌面、爆炸潜水表和雾天天桥海报使用 GPT Image 2。樱桃红赛车鞋静帧使用香蕉2（Nano Banana 2）。库里的动效提示词使用 Seedance 2.0。",
          },
          {
            question: "GPT Image 提示词怎么写？",
            answer:
              "先写交付物，再写主体和材质，然后写光线、表面和裁切。野战表提示词写了拉丝钢壳、奶油色表盘、海军蓝尼龙表带、表耳上的水珠、湿润深色石面、黄铜手电、可控轮廓光，以及电商奢侈品裁切，并要求不要商标、水印和多余文字。",
          },
          {
            question: "爆炸潜水表提示词怎么组织？",
            answer:
              "Harbor 300 提示词写明这是一块原创机械潜水表，并列出分离悬浮的零件：钢壳、陶瓷表圈、蓝宝石镜面、镀金摆陀、摆轮、发条盒和橡胶表带。它要求细引导线、短标签、炭灰亚麻背景和博物馆射灯。",
          },
          {
            question: "用同样的模型在哪里生成？",
            answer:
              "广告静帧打开 GPT Image 2，商品静帧例如樱桃红赛车鞋打开香蕉2，动效测试打开 Seedance 2.0。在本页复制提示词后，可以在画布中打开。",
          },
        ],
      },
    },
  },
  ja: jaPageCopy,
  ko: koPageCopy,
} as const satisfies Record<MarketingLocale, unknown>;
