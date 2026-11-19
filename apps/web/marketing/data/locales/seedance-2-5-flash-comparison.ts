import type { MarketingLocale } from "../../lib/i18n";

export const seedanceFlashComparisonPageLocales = ["en", "zh-CN"] as const;

const en = {
  title: "Seedance 2.5 Flash vs 2.5: speed, price, quality | Berryon",
  description:
    "Flash is about twice as fast and roughly 34% cheaper at 480p/720p, but 2.5 wins fast action and 1080p. Compare specs, official prices and a real paired test.",
  eyebrow: "SEEDANCE 2.5 FLASH VS 2.5",
  heading: "Flash vs 2.5: choose by shot, not by spec sheet",
  intro:
    "Both models share the Seedance 2.5 family, native audio and a 4–30 second range. The useful differences are resolution, speed, price, and how each handles fast action versus long one-takes. This page compares the text-to-video surfaces Berryon ships.",
  ctaFlash: "Generate with Flash →",
  ctaFull: "Try Seedance 2.5 →",
  lastUpdated: "Last updated November 17, 2026",
  decisionTitle: "The 30-second answer",
  decisions: [
    {
      model: "Flash",
      title: "Use Flash for",
      body: "Prompt tests, talky or slow shots, long multi-beat one-takes, and high-volume 480p/720p drafts.",
    },
    {
      model: "2.5",
      title: "Use 2.5 for",
      body: "Fast physical action, 1080p delivery, and final shots where every contact frame matters.",
    },
    {
      model: "Both",
      title: "Do not",
      body: "Treat Flash as a preview of 2.5. Switching model or resolution starts a new generation; the motion changes.",
    },
  ],
  specTitle: "Specs that change the decision",
  specHead: ["", "Flash", "2.5"],
  specRows: [
    ["Resolution", "480p / 720p", "480p / 720p / 1080p"],
    ["Duration", "4–30s", "4–30s"],
    ["Native audio", "Yes", "Yes"],
    ["Berryon surface", "Text-to-video", "Text-to-video"],
    ["1080p", "No", "Yes"],
    ["4K", "No", "Provider only; not this page"],
    ["Speed", "~2× faster (vendor; one public test 2–3×)", "Baseline"],
    ["Best for", "Drafts, dialogue, slow shots, long one-takes", "Fast action, 1080p, final shots"],
  ],
  priceTitle: "Official prices for the same 5-second clip",
  priceNote:
    "BytePlus ModelArk list prices checked 2026-11-17. Providers differ: APIMart and fal are not the same. Berryon credits are quoted in the generator.",
  priceHead: ["Resolution", "Flash", "2.5"],
  priceRows: [
    ["480p", "$0.34 / $0.07 per second", "$0.514 / $0.103 per second"],
    ["720p", "$0.76 / $0.15 per second", "$1.156 / $0.231 per second"],
    ["1080p", "Not supported", "$2.843 / $0.569 per second"],
    ["30s at 720p", "~$4.50", "~$6.90"],
  ],
  questionsTitle: "Questions people actually ask",
  questions: [
    [
      "Is Flash good enough for final delivery?",
      "For dialogue, slow shots and long one-takes at 480p/720p, often yes. For fast physical action or 1080p, no. Test the exact shot; the answer is shot-dependent.",
    ],
    [
      "How much cheaper is Flash?",
      "About 34% less per second at 480p and 720p on BytePlus list price. A 30-second 720p clip is about $4.50 on Flash vs $6.90 on 2.5. Provider pricing can change the gap.",
    ],
    ["Can Flash generate 1080p?", "No. 1080p and 4K are 2.5-only. Flash rejects 1080p."],
    [
      "Can I upload reference images or video?",
      "Not on Berryon's Flash page. It runs text-to-video, like the Seedance 2.5 page. Provider APIs may support references, but this page does not expose them.",
    ],
    [
      "Is Flash a preview of 2.5?",
      "No. Switching model or resolution is a new generation; motion and composition will change.",
    ],
    [
      "Why do providers charge different prices?",
      "Markups, audio/video input pricing, reference pricing and plan tiers differ. Compare cost per usable clip, not the headline per-second rate.",
    ],
    [
      "How do I keep costs down?",
      "Use 480p for drafts, regenerate approved shots at 720p, upscale only when needed, compare providers, and budget for rerolls.",
    ],
  ],
  testTitle: "What a public paired test found",
  testIntro:
    "A 2026-11-16 public test ran 12 clips: three prompts, both models, 480p and 720p, one run per cell. These are observations from that test, not a universal ranking and not Berryon's own samples.",
  tests: [
    {
      title: "Fast physical action",
      brief: "A dog leaps and catches a frisbee mid-air.",
      result:
        "2.5 showed the disc in flight and the landing. Flash skipped the flight both times; the disc appeared in the dog's mouth after the jump.",
    },
    {
      title: "Long one-take with many beats",
      brief: "A 30-second courier route with a parcel, jacket, archway, fountain and handoff.",
      result:
        "Flash kept the yellow parcel and green jacket; 2.5 missed the parcel, changed the jacket color and added a backpack.",
    },
    {
      title: "Dialogue close-up",
      brief: "A baker speaks to camera in a bakery before sunrise.",
      result: "Both delivered the line and framing. At 480p, 2.5 ignored the pre-sunrise light.",
    },
  ],
  testNote:
    "One run per cell. Treat the speed and quality numbers as indicative; rerun your own prompt before committing to a final.",
  testSource: "Read the public prompt-by-prompt test ↗",
  costTitle: "Cost examples",
  costNote:
    "BytePlus list prices; actual Berryon credits are quoted in the generator. Rerolls are not included.",
  costHead: ["Clip", "Flash", "2.5"],
  costRows: [
    ["5s 480p", "$0.34", "$0.514"],
    ["5s 720p", "$0.76", "$1.156"],
    ["30s 720p", "~$4.50", "~$6.90"],
    ["5s 1080p", "Not supported", "$2.843"],
  ],
  limitsTitle: "Limits and failure modes",
  limits: [
    "Flash has no 1080p/4K and no draft pass.",
    "Berryon's Flash page is text-to-video only: no reference image, video, audio, first/last frame, edit, or extend.",
    "Fast physical action can lose the middle of the motion; use 2.5 or a tighter, timestamped prompt.",
    "Realistic faces may be blocked by provider moderation; policies differ and can change.",
    "Changing model or resolution is a new generation, not a preview.",
  ],
  methodologyTitle: "Method and sources",
  methodology:
    "Official specs and prices: BytePlus ModelArk pricing, APIMart model page and fal model page, checked 2026-11-17. The paired test is a public third-party test from 2026-11-16 (12 clips, one run per cell). Berryon's own paired samples are not published on this page yet.",
  sources: [
    ["BytePlus ModelArk pricing", "https://docs.byteplus.com/en/docs/modelark/model-pricing"],
    ["APIMart Seedance 2.5 Flash", "https://apimart.ai/zh/model/doubao-seedance-2-5-flash"],
    ["fal Seedance 2.5 Flash", "https://fal.ai/models/bytedance/seedance-2.5/flash/text-to-video"],
  ],
  relatedTitle: "Related pages",
  related: [
    ["Seedance 2.5 Flash", "/seedance-2-5-flash"],
    ["Seedance 2.5", "/seedance-2-5"],
    ["AI video generator", "/ai-video-generator"],
  ],
};

const zh: typeof en = {
  title: "Seedance 2.5 Flash vs 2.5：速度、价格、质量 | Berryon",
  description:
    "Flash 在 480p/720p 下约快一倍、便宜约 34%，但快速动作和 1080p 仍是 2.5 更强。对照官方规格、价格和一次真实成对测试。",
  eyebrow: "SEEDANCE 2.5 FLASH VS 2.5",
  heading: "Flash vs 2.5：按镜头选，不按参数表选",
  intro:
    "两个模型同属 Seedance 2.5 家族，都支持原生声音和 4–30 秒。真正有用的是分辨率、速度、价格，以及快速动作和长镜头下的差异。本页对比的是 Berryon 实际提供的文生视频能力。",
  ctaFlash: "用 Flash 生成 →",
  ctaFull: "试用 Seedance 2.5 →",
  lastUpdated: "更新于 2026 年 11 月 17 日",
  decisionTitle: "30 秒结论",
  decisions: [
    {
      model: "Flash",
      title: "用 Flash 做",
      body: "提示词测试、对话或慢镜头、多 beat 长镜头，以及批量 480p/720p 草稿。",
    },
    {
      model: "2.5",
      title: "用 2.5 做",
      body: "快速物理动作、1080p 交付，以及每个接触帧都要准确的最终镜头。",
    },
    {
      model: "两者",
      title: "不要",
      body: "把 Flash 当成 2.5 的预览。换模型或换分辨率都是重新生成，动作会变。",
    },
  ],
  specTitle: "影响选择的规格",
  specHead: ["", "Flash", "2.5"],
  specRows: [
    ["分辨率", "480p / 720p", "480p / 720p / 1080p"],
    ["时长", "4–30 秒", "4–30 秒"],
    ["原生声音", "支持", "支持"],
    ["Berryon 页面能力", "文生视频", "文生视频"],
    ["1080p", "不支持", "支持"],
    ["4K", "不支持", "仅 provider；本页不支持"],
    ["速度", "约快 2 倍（厂商；一次公开测试 2–3 倍）", "基准"],
    ["适合", "草稿、对话、慢镜头、长镜头", "快速动作、1080p、最终镜头"],
  ],
  priceTitle: "同样 5 秒视频的官方价格",
  priceNote:
    "BytePlus ModelArk 目录价，2026-11-17 核对。不同 provider 价格不同：APIMart 和 fal 并不一样。Berryon 积分以生成器报价为准。",
  priceHead: ["分辨率", "Flash", "2.5"],
  priceRows: [
    ["480p", "$0.34 / 每秒 $0.07", "$0.514 / 每秒 $0.103"],
    ["720p", "$0.76 / 每秒 $0.15", "$1.156 / 每秒 $0.231"],
    ["1080p", "不支持", "$2.843 / 每秒 $0.569"],
    ["30 秒 720p", "约 $4.50", "约 $6.90"],
  ],
  questionsTitle: "用户真正会问的问题",
  questions: [
    [
      "Flash 够不够做最终交付？",
      "对话、慢镜头和 480p/720p 长镜头，通常够用；快速物理动作或 1080p 不够。要按具体镜头测试，答案取决于镜头。",
    ],
    [
      "Flash 便宜多少？",
      "按 BytePlus 目录价，480p 和 720p 每秒约便宜 34%。30 秒 720p 约 $4.50，2.5 约 $6.90。不同 provider 会改变差距。",
    ],
    ["Flash 能出 1080p 吗？", "不能。1080p 和 4K 只有 2.5 支持，Flash 会拒绝 1080p。"],
    [
      "可以上传参考图或参考视频吗？",
      "Berryon 的 Flash 页面不行，它是文生视频，和 Seedance 2.5 页面一样。Provider API 可能支持参考素材，但本页没有开放。",
    ],
    ["Flash 是 2.5 的预览吗？", "不是。换模型或换分辨率就是重新生成，动作和构图都会变。"],
    [
      "为什么不同 provider 价格差很多？",
      "加价、音频/视频输入计价、参考素材计价和套餐档位都不同。要按“每个可用片段”的成本比较，而不是只看每秒单价。",
    ],
    [
      "怎么控制成本？",
      "用 480p 做草稿，通过的镜头再出 720p，必要时再 upscale；比较 provider，并把失败重 roll 计入预算。",
    ],
  ],
  testTitle: "一次公开成对测试的结果",
  testIntro:
    "2026-11-16 的公开测试跑了 12 个 clip：3 个 prompt、两个模型、480p 和 720p，每格只跑一次。这些是该测试的观察，不是普遍排名，也不是 Berryon 自己的样例。",
  tests: [
    {
      title: "快速物理动作",
      brief: "一只狗跳起，在空中接住飞盘。",
      result: "2.5 画出了飞盘飞行和落地；Flash 两次都跳过了飞行，狗跳完后飞盘直接出现在嘴里。",
    },
    {
      title: "多 beat 长镜头",
      brief: "30 秒 courier 路线：包裹、外套、拱门、喷泉和交接。",
      result: "Flash 保住了黄色包裹和绿色外套；2.5 漏掉包裹、外套颜色变了，还多出背包。",
    },
    {
      title: "对话特写",
      brief: "面包师在日出前的面包店里对镜头说话。",
      result: "两者都完成了台词和构图；480p 下 2.5 忽略了日出前的光线。",
    },
  ],
  testNote: "每格只跑一次。速度和质量的数字只作参考；正式使用前请用自己的 prompt 复测。",
  testSource: "查看公开的逐 prompt 测试 ↗",
  costTitle: "成本示例",
  costNote: "BytePlus 目录价；Berryon 实际积分以生成器报价为准，不含失败重 roll。",
  costHead: ["片段", "Flash", "2.5"],
  costRows: [
    ["5 秒 480p", "$0.34", "$0.514"],
    ["5 秒 720p", "$0.76", "$1.156"],
    ["30 秒 720p", "约 $4.50", "约 $6.90"],
    ["5 秒 1080p", "不支持", "$2.843"],
  ],
  limitsTitle: "限制与失败模式",
  limits: [
    "Flash 没有 1080p/4K，也没有草稿流程。",
    "Berryon 的 Flash 页面只做文生视频：没有参考图、参考视频、参考音频、首尾帧、编辑或延长。",
    "快速物理动作可能丢失中间状态；用 2.5，或写更细的时间戳 prompt。",
    "真实人脸可能被 provider 的内容审核拦截；政策因 provider 而异，也会变化。",
    "换模型或换分辨率是重新生成，不是预览。",
  ],
  methodologyTitle: "方法与来源",
  methodology:
    "官方规格和价格来自 BytePlus ModelArk、APIMart 模型页和 fal 模型页，2026-11-17 核对。成对测试是 2026-11-16 的公开第三方测试（12 个 clip，每格一次）。本页暂未发布 Berryon 自己的成对样例。",
  sources: [
    ["BytePlus ModelArk 价格", "https://docs.byteplus.com/en/docs/modelark/model-pricing"],
    ["APIMart Seedance 2.5 Flash", "https://apimart.ai/zh/model/doubao-seedance-2-5-flash"],
    ["fal Seedance 2.5 Flash", "https://fal.ai/models/bytedance/seedance-2.5/flash/text-to-video"],
  ],
  relatedTitle: "相关页面",
  related: [
    ["Seedance 2.5 Flash", "/seedance-2-5-flash"],
    ["Seedance 2.5", "/seedance-2-5"],
    ["AI 视频生成器", "/ai-video-generator"],
  ],
};

export function getSeedanceFlashComparisonCopy(locale: MarketingLocale) {
  return { en, "zh-CN": zh }[locale as "en" | "zh-CN"] ?? en;
}
