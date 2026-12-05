import type { MarketingLocale } from "../../lib/i18n";

const en = {
  title: "Seedance 2.5 AI Video Generator | Berryon",
  description:
    "Seedance 2.5 AI video generator on Berryon. Text-to-video with sound, 4–30s, 480p–1080p. Volleyball and pottery samples are 15s, 720p, 16:9.",
  h1: "Seedance 2.5 AI video generator",
  eyebrow: "ByteDance · video + audio",
  facts: "15s · 720p · 16:9 · native sound",
  tryCta: "Generate on this page",
  promptLabel: "Generation prompt",
  intro:
    "Seedance 2.5 is an AI video generator you can run on Berryon. Each run is one text-to-video clip with sound: 4–30 seconds, at 480p, 720p, or 1080p, in 21:9, 16:9, 4:3, 1:1, 3:4, or 9:16. This page does not take reference images. The volleyball rally and pottery studio above are real 15-second, 720p, 16:9 samples with native sound.",
  compare: "Watch the 2.5 vs 2.0 tests →",
  source: "Model announcement ↗",
  presetTitles: { volleyball: "Volleyball rally", pottery: "Pottery studio" },
  previewAlt: "Seedance 2.5 volleyball example",
  toolTitle: "Make a scene",
  prompt: "Your video prompt",
  duration: "Duration (seconds)",
  ratio: "Aspect ratio",
  settings: "Seedance 2.5 · 720p · native sound · one video",
  credits: "credits per generation",
  generate: "Generate video",
  login: "Sign in to generate",
  busy: "Generating your video…",
  empty: "Your finished video will appear here.",
  download: "Open / download video ↗",
  error: "Could not submit the video. Try again to check this same request.",
  pollingError: "Could not refresh the task. We’ll keep checking; do not submit again.",
  missing: "This task is no longer available.",
  failed: "Video generation failed. Reserved credits are released.",
  cancelled: "Generation was cancelled. Reserved credits are released.",
  plans: "View subscription plans",
  paywall: "You need more credits to generate this video.",
  note: "Sign in with enough credits to generate. Credits are reserved on submission and released if generation fails.",
  queueFull: "Your active generation limit is reached. Wait for an existing task to finish.",
  rejected: "This request was rejected. Check the prompt and settings, then try again.",
  retry: "Check submission again",
  promptPlaceholder:
    "Describe who is in the scene, the sequence of actions, the camera, and the sound…",
  seconds: "s",
  evidenceTitle: "Two production briefs, one 2.5 take each",
  evidenceLabel: "EVIDENCE",
  workflowLabel: "WORKFLOW",
  sampleLabel: "One independent 2.5 sample",
  evidenceBody:
    "Each card is one independent Seedance 2.5 sample. The prompt is shown in full so the result can be judged against the brief.",
  evidence: [
    {
      title: "Volleyball rally",
      audio: "Gym ambience, shoe squeaks and ball impacts",
      note: "Observed: the single rally, camera tracking and native gym sound remain legible through the take.",
    },
    {
      title: "Pottery studio",
      audio: "Wheel motor, water and room ambience",
      note: "Observed: the continuous hand-to-face action, bowl continuity and room sound make this a useful single-take check.",
    },
  ],
  workflowTitle: "From brief to usable take",
  workflowSteps: [
    ["1. Structure the brief", "Name the subject, ordered actions, camera movement and sound."],
    [
      "2. Set the delivery",
      "Choose duration and aspect ratio in the generator; the current model settings and credit cost are shown there.",
    ],
    [
      "3. Review the take",
      "Check continuity, timing and audio before opening or downloading the result.",
    ],
  ],
  productionTitle: "A prompt structure for production work",
  productionBody:
    "Use: subject and setting → timeline with observable actions → camera and continuity constraints → lighting and sound → exclusions. Keep one shot focused on a small number of causally linked actions.",
  limitsTitle: "Know the limits",
  limits: [
    "Complex choreography can still drift between beats.",
    "Small text, faces and fine object geometry need review at the requested output size.",
    "A detailed prompt guides the take; it does not guarantee exact timing or continuity.",
    "Native sound should be reviewed alongside the picture before delivery.",
  ],
  faqTitle: "Seedance 2.5 FAQ",
  faqs: [
    [
      "Is this the same Seedance 2.5 as on BytePlus or Dreamina?",
      "Berryon runs the same ByteDance Seedance 2.5 model in its canvas. You can generate on this page without a BytePlus or Dreamina account. Berryon’s Seedance 2.5 is text-to-video with sound, 4–30 seconds at 480p, 720p, or 1080p, and it does not accept reference images, video, or audio uploads.",
    ],
    [
      "Do I need a Seedance 2.5 API key?",
      "No. No API application is needed. Sign in and run Seedance 2.5 directly in Berryon. Berryon does not offer a public API.",
    ],
    [
      "What is the Seedance 2.5 release date?",
      "This page does not publish a model launch date. The model announcement is linked above the generator. The volleyball and pottery Seedance 2.5 samples were generated on September 16, 2026.",
    ],
    [
      "What does one generation produce?",
      "The generator submits one Seedance 2.5 video per request. Current duration, resolution, audio behavior and credits are controlled by the generator and model registry.",
    ],
    [
      "Can I use these examples as production references?",
      "Yes. They are independent 2.5 samples with their full briefs and observed behavior shown for evaluation. Always review the generated take before delivery.",
    ],
    [
      "How is 2.5 different from 2.0?",
      "Use our same-prompt comparison to inspect the two model versions side by side. The comparison page keeps the 2.0 and 2.5 outputs explicitly labeled.",
    ],
    [
      "Does Seedance 2.5 include sound?",
      "The page is configured for the model's native sound capability. Review the final audio because results depend on the prompt and generated take.",
    ],
  ],
  relatedTitle: "Related video models",
  related: [
    ["Seedance 2.5 Flash", "/seedance-2-5-flash"],
    ["Seedance 2.5 Flash vs 2.5", "/seedance-2-5-flash-vs-2-5"],
    ["Seedance 2.0 comparison", "/seedance-2-5-vs-2-0"],
    ["AI video generator", "/ai-video-generator"],
    ["AI film shots", "/ai-film-generator"],
  ],
};
const zh: typeof en = {
  title: "Seedance 2.5 AI 视频生成器 | Berryon",
  description:
    "可在 Berryon 上使用的 Seedance 2.5 AI 视频生成器。有声文生视频，4–30 秒，480p–1080p。排球与陶艺样例为 15 秒、720p、16:9。",
  h1: "Seedance 2.5 AI 视频生成器",
  eyebrow: "字节跳动 · 视频 + 声音",
  facts: "15 秒 · 720p · 16:9 · 原生声音",
  tryCta: "在本页生成",
  promptLabel: "生成提示词",
  intro:
    "Seedance 2.5 是可以在 Berryon 上直接使用的 AI 视频生成器。每次生成一条有声文生视频：4–30 秒，480p、720p 或 1080p，画幅为 21:9、16:9、4:3、1:1、3:4 或 9:16。本页不接受参考图。上方的排球回合和陶艺工作室是真实样例，15 秒、720p、16:9，带原生声音。",
  compare: "观看 2.5 与 2.0 的实测对照 →",
  source: "模型发布介绍 ↗",
  presetTitles: { volleyball: "排球回合", pottery: "陶艺工作室" },
  previewAlt: "Seedance 2.5 排球样例",
  toolTitle: "生成一个场景",
  prompt: "视频提示词",
  duration: "时长（秒）",
  ratio: "画幅",
  settings: "Seedance 2.5 · 720p · 原生声音 · 一次生成 1 条",
  credits: "积分 / 次",
  generate: "生成视频",
  login: "登录后生成",
  busy: "正在生成视频…",
  empty: "生成完成后，视频会出现在这里。",
  download: "打开 / 下载视频 ↗",
  error: "暂时无法确认提交结果。重试会查询同一次请求，不会重复提交。",
  pollingError: "暂时无法刷新任务，将继续查询，请勿重复提交。",
  missing: "此任务已不可用。",
  failed: "视频生成失败，预留积分会释放。",
  cancelled: "视频生成已取消，预留积分会释放。",
  plans: "查看订阅方案",
  paywall: "积分不足，请补充积分后再生成。",
  note: "登录且积分充足即可生成。提交时预留积分，生成失败会释放。",
  queueFull: "同时生成的任务已达上限，请等待已有任务完成后重试。",
  rejected: "请求未被接受，请检查提示词和设置后重试。",
  retry: "重新确认提交",
  promptPlaceholder: "描述人物、动作先后、镜头移动和声音。越明确，越容易判断模型有没有做到。",
  seconds: "秒",
  evidenceTitle: "两份生产需求，各一条 2.5 样例",
  evidenceLabel: "实测证据",
  workflowLabel: "工作流",
  sampleLabel: "独立的 2.5 样例",
  evidenceBody: "每张卡只对应一次独立的 Seedance 2.5 样例，并展示完整提示词，方便按需求检查结果。",
  evidence: [
    {
      title: "排球回合",
      audio: "场馆环境声、鞋底摩擦和击球声",
      note: "观察：单次回合、横向跟拍和场馆原生声音在整段中都比较容易核对。",
    },
    {
      title: "陶艺工作室",
      audio: "拉坯机、水声和室内环境声",
      note: "观察：连续的手部到面部动作、碗的连续性和室内声音适合做单镜头检查。",
    },
  ],
  workflowTitle: "从需求到可用镜头",
  workflowSteps: [
    ["1. 组织需求", "写清主体、动作顺序、镜头移动和声音。"],
    [
      "2. 设置交付参数",
      "在生成器中选择时长和画幅；当前模型参数与积分以生成器和模型 registry 为准。",
    ],
    ["3. 检查样例", "打开或下载结果，核对连续性、节奏和声音。"],
  ],
  productionTitle: "生产级提示词结构",
  productionBody:
    "按这个顺序写：主体与场景 → 带时间点的可观察动作 → 镜头与连续性约束 → 光线与声音 → 排除项。一个镜头聚焦少量有因果关系的动作。",
  limitsTitle: "使用限制",
  limits: [
    "复杂编舞仍可能在动作节点之间漂移。",
    "小字、面部和细小物体几何需要按最终尺寸复核。",
    "详细提示词可以引导镜头，但不能保证精确时序或连续性。",
    "原生声音应与画面一起检查后再交付。",
  ],
  faqTitle: "Seedance 2.5 常见问题",
  faqs: [
    [
      "这和 BytePlus 或 Dreamina 上的 Seedance 2.5 是同一个吗？",
      "Berryon 在画布里运行的是同一个字节跳动 Seedance 2.5 模型。在本页生成不需要 BytePlus 或 Dreamina 账号。Berryon 上的版本是有声文生视频，时长 4–30 秒，分辨率 480p、720p 或 1080p，不接受参考图、视频或音频上传。",
    ],
    [
      "需要 Seedance 2.5 API key 吗？",
      "不需要。不用申请 API，也不需要 API key。登录后即可在 Berryon 里直接运行 Seedance 2.5。Berryon 不提供公开 API。",
    ],
    [
      "Seedance 2.5 的发布日期是哪天？",
      "本页不公布模型上线日期。生成器上方链接了模型发布介绍。本页的排球和陶艺 Seedance 2.5 样例生成于 2026 年 9 月 16 日。",
    ],
    [
      "一次生成会得到什么？",
      "每次请求生成一条 Seedance 2.5 视频。当前时长、分辨率、声音行为和积分由生成器与模型 registry 控制。",
    ],
    [
      "这些样例能作为生产参考吗？",
      "可以。页面展示了独立的 2.5 样例、完整需求和观察结果，但正式交付前仍需检查生成结果。",
    ],
    [
      "2.5 和 2.0 有什么区别？",
      "可以打开同提示词对照页并排检查两个版本；页面会明确标注 2.0 与 2.5 输出。",
    ],
    [
      "Seedance 2.5 支持声音吗？",
      "本页按模型的原生声音能力配置。最终声音仍取决于提示词与生成结果，需要复核。",
    ],
  ],
  relatedTitle: "相关视频模型",
  related: [
    ["Seedance 2.5 Flash", "/seedance-2-5-flash"],
    ["Seedance 2.5 Flash vs 2.5", "/seedance-2-5-flash-vs-2-5"],
    ["Seedance 2.0 对照", "/seedance-2-5-vs-2-0"],
    ["AI 视频生成器", "/ai-video-generator"],
    ["电影感镜头", "/ai-film-generator"],
  ],
};
export const seedance25PageLocales = ["en", "zh-CN"] as const satisfies readonly MarketingLocale[];
export function getSeedance25Copy(locale: MarketingLocale) {
  return { en, "zh-CN": zh }[locale as "en" | "zh-CN"] ?? en;
}
