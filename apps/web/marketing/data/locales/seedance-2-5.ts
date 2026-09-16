import type { MarketingLocale } from "../../lib/i18n";

const en = {
  title: "Seedance 2.5 — AI video generator | Berryon",
  description:
    "Generate a Seedance 2.5 video with native sound. Write a scene, choose a duration, and generate with your Berryon credits.",
  intro:
    "Turn a production brief into a video with sound. ByteDance’s Seedance 2.5 supports clips up to 30 seconds, with improvements aimed at complex action, dialogue and camera direction. Start with one scene below, or examine our same-prompt tests against 2.0.",
  compare: "Watch the 2.5 vs 2.0 tests →",
  source: "Model announcement ↗",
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
};
const zh: typeof en = {
  title: "Seedance 2.5 视频生成器 | Berryon",
  description: "用 Seedance 2.5 生成有声视频：写下场景、选择时长，登录后使用 Berryon 积分生成。",
  intro:
    "把拍摄需求变成一段有声视频。字节跳动 Seedance 2.5 支持最长 30 秒的输出，重点改善复杂动作、人物对白和镜头调度。可以直接用下面的工具生成，也可以先看我们与 2.0 的同提示词实测。",
  compare: "观看 2.5 与 2.0 的实测对照 →",
  source: "模型发布介绍 ↗",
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
};
export const seedance25PageLocales = ["en", "zh-CN"] as const satisfies readonly MarketingLocale[];
export function getSeedance25Copy(locale: MarketingLocale) {
  return { en, "zh-CN": zh }[locale as "en" | "zh-CN"] ?? en;
}
