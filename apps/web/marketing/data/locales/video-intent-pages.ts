import type { MarketingLocale } from "../../lib/i18n";
import { SIGNUP_BALANCE_LEGACY_CREDIT_UNITS as SIGNUP_BONUS_CREDITS } from "../../lib/legacy-credit-units";
import {
  aiFilmGenerator,
  aiMovieTrailerGenerator,
  aiVideoGenerator,
  type VideoIntentPageId,
  videoIntentOpeningQuote,
  videoIntentSampleQuote,
} from "../video-intent-pages";

type ClipCopy = { title: string; alt: string; caption: string };

type VideoIntentCopy = {
  title: string;
  description: string;
  h1: string;
  eyebrow: string;
  lede: string;
  facts: string;
  generateCta: string;
  canvasCta: string;
  creditsCta: string;
  galleryTitle: string;
  clips: Record<string, ClipCopy>;
  generatorTitle: string;
  generatorNote: string;
  limitsTitle: string;
  limits: readonly string[];
  faqTitle: string;
  faqs: readonly (readonly [string, string])[];
  relatedTitle: string;
  related: readonly (readonly [string, string])[];
};

const filmQuote = videoIntentSampleQuote(aiFilmGenerator);
const trailerQuote = videoIntentSampleQuote(aiMovieTrailerGenerator);
const generatorQuote = videoIntentOpeningQuote(aiVideoGenerator);

const en: Record<VideoIntentPageId, VideoIntentCopy> = {
  generator: {
    title: "AI video generator for live models | Berryon",
    description:
      "Generate one clip on Berryon with Seedance, Kling, Veo, Happy Horse, Grok, or MiniMax. Credits show before you submit.",
    h1: "AI video generator",
    eyebrow: "Live models",
    lede: "Pick a model, describe one shot, and run it on this page.",
    facts: "Text to video · Seedance 2.5 up to 30s · Kling 3–15s · Veo 4, 6, or 8s",
    generateCta: "Generate a clip",
    canvasCta: "Open this shot on the canvas",
    creditsCta: "Credit packs",
    galleryTitle: "Clips from models Berryon runs",
    clips: {
      pottery: {
        title: "Seedance 2.5 · pottery",
        alt: "Seedance 2.5 documentary of a potter at the wheel",
        caption: "15s · 720p · 16:9. One continuous take. Audio is requested for Seedance.",
      },
      robot: {
        title: "Happy Horse · garden robot",
        alt: "Happy Horse clip of a small robot planting a seed",
        caption: "4s · 720p · 16:9.",
      },
      workshop: {
        title: "Veo Fast · workshop",
        alt: "Veo Fast dolly through a pottery workshop",
        caption: "4s · 16:9. Veo has no resolution control on Berryon.",
      },
      "citrus-soda": {
        title: "Veo · citrus soda",
        alt: "Veo push-in on an amber citrus soda bottle",
        caption: "4s · 16:9. No readable brand in the frame.",
      },
      terrarium: {
        title: "Veo Fast · terrarium",
        alt: "Veo Fast orbit around a glass terrarium",
        caption: "4s · 16:9.",
      },
      "grok-mug": {
        title: "Grok · mug",
        alt: "Grok Imagine Video of a white mug printed with berryon.ai",
        caption: "6s · 720p · 16:9. The mug is printed with readable berryon.ai.",
      },
      starter: {
        title: "4s starter",
        alt: "Seedance 1.5 Pro pours coffee into a ceramic cup",
        caption: "4s · 16:9. Opening price for this form.",
      },
    },
    generatorTitle: "Generate on a live model",
    generatorNote: `The form calls Berryon’s video API. It opens on Seedance 1.5 Pro, 4 seconds: ${generatorQuote} credits. A new account gets ${SIGNUP_BONUS_CREDITS} permanent credits once, so this opening run stays inside that grant. The quote updates when you change model, length, or resolution. The 15-second pottery clip stays in the gallery as its own preset. Reference images and video edit stay on the canvas. Seedance 2.0 and MiniMax H3 are in the list and have no separate tile here.`,
    limitsTitle: "What one run returns",
    limits: [
      "One submission is one mp4. Berryon does not stitch shots, burn subtitles, or lay a score.",
      "Seedance 2.5 is text-only on this form. Kling 3.0 Pro is 3–15 seconds. Veo is 4, 6, or 8 seconds.",
      "Seedance sends an audio flag. Kling, Veo, Happy Horse, Grok, and MiniMax do not.",
    ],
    faqTitle: "Generator FAQ",
    faqs: [
      [
        "Which models can I run?",
        "Seedance 2.5, Seedance 2.0, Seedance 1.5 Pro, Kling 3.0 Pro, Veo 3.1, Veo Fast, Happy Horse, Grok Imagine Video 1.5, and MiniMax H3.",
      ],
      [
        "Can I upload a start frame here?",
        "Not on this form. The canvas accepts a first frame, and some models accept end frames or reference images.",
      ],
      [
        "Where are film shots and trailer beats?",
        "Film shots are on the AI film page. Trailer beats are on the AI movie trailer page. Both use these same models.",
      ],
    ],
    relatedTitle: "Shot types and models",
    related: [
      ["AI film shots", "/ai-film-generator"],
      ["Trailer beats", "/ai-movie-trailer-generator"],
      ["Seedance 2.5", "/seedance-2-5"],
      ["Kling 3.0", "/kling-3-0"],
      ["Veo 3.1", "/veo-3-1"],
      ["Grok Imagine Video", "/grok-imagine-video"],
      ["MiniMax H3", "/minimax-h3"],
    ],
  },
  film: {
    title: "AI film generator for cinematic shots | Berryon",
    description:
      "Generate one cinematic shot on Berryon with Kling or Seedance. A shot is a single clip, not a finished film with cuts, subtitles, or score.",
    h1: "AI film generator",
    eyebrow: "One cinematic shot",
    lede: "A ridge, a kite, a paper boat, a koi. Each tile is one continuous shot.",
    facts: "Single clip · Kling 3.0 Pro · Seedance up to 30s · no subtitle track · no score",
    generateCta: "Generate this shot",
    canvasCta: "Open this shot on the canvas",
    creditsCta: "Credit packs",
    galleryTitle: "Shots Berryon already rendered",
    clips: {
      ridge: {
        title: "Alpine ridge",
        alt: "Kling 3.0 Pro crane over a misty ridge and a distant hiker",
        caption: "kling-v3-pro · 6s · 16:9. One crane-up.",
      },
      kite: {
        title: "Salt-flat kite",
        alt: "Kling 3.0 Pro tracking a red kite over a salt flat",
        caption: "kling-v3-pro · 4s · 16:9.",
      },
      boat: {
        title: "Paper boat",
        alt: "Kling 3.0 Pro tracking a red paper boat in rainwater",
        caption: "kling-v3-pro · 5s · 16:9.",
      },
      koi: {
        title: "Silver koi",
        alt: "Seedance 1.5 Pro following a silver koi underwater",
        caption: "seedance-v1.5-pro · 4s · 16:9. This model requests audio.",
      },
      ferry: {
        title: "Ferry deck",
        alt: "Happy Horse pan across a ferry deck with berryon.ai on a life ring",
        caption:
          "happy-horse · 8s · 720p. The life ring reads berryon.ai. The other shots on this page do not.",
      },
    },
    generatorTitle: "Generate one shot",
    generatorNote: `Opens on Kling 3.0 Pro, 6 seconds: ${filmQuote} credits. A new account gets ${SIGNUP_BONUS_CREDITS} permanent credits once, so this shot stays inside that grant. Switch to Seedance 2.5 for a longer single take, up to 30 seconds. The result is still one clip, with no cuts, subtitles, or score.`,
    limitsTitle: "What this page does not assemble",
    limits: [
      "No multi-shot timeline. A storyboard table on the canvas is text, not a rendered film.",
      "No burned-in titles or dialogue subtitles. On-screen text is only what the model happens to draw.",
      "No music bed. Seedance can request native audio. Kling does not send an audio flag.",
    ],
    faqTitle: "Film shot FAQ",
    faqs: [
      [
        "Will I get a short film?",
        "You get one shot. Kling 3.0 Pro stops at 15 seconds. Seedance 2.5 can hold a single take up to 30 seconds. Cutting those shots together happens outside Berryon.",
      ],
      [
        "Which model should open a landscape?",
        "The ridge, kite, and paper boat were Kling 3.0 Pro. The koi was Seedance 1.5 Pro. The ferry was Happy Horse.",
      ],
      [
        "Can the next shot match this one?",
        "Not as a locked sequence. Describe the same subject again, or start the next clip from a frame on the canvas.",
      ],
    ],
    relatedTitle: "Related",
    related: [
      ["AI video generator", "/ai-video-generator"],
      ["Trailer beats", "/ai-movie-trailer-generator"],
      ["Kling 3.0", "/kling-3-0"],
      ["Seedance 2.5", "/seedance-2-5"],
      ["Veo 3.1", "/veo-3-1"],
    ],
  },
  trailer: {
    title: "AI movie trailer generator for one beat | Berryon",
    description:
      "Generate one trailer beat on Berryon: a sports rally, a night orbit, a splash. One clip, not a cut trailer with titles or a score.",
    h1: "AI movie trailer generator",
    eyebrow: "One trailer beat",
    lede: "A crossover, a night orbit, a splash. Use the beat. The cut and the music stay outside this page.",
    facts: "Single clip · 16:9 · Kling or Seedance 2.5 · no title cards · no score",
    generateCta: "Generate this beat",
    canvasCta: "Open this beat on the canvas",
    creditsCta: "Credit packs",
    galleryTitle: "Beats Berryon already rendered",
    clips: {
      court: {
        title: "Court drive",
        alt: "Kling 3.0 Pro handheld follow of a basketball crossover",
        caption: "kling-v3-pro · 6s · 16:9.",
      },
      volleyball: {
        title: "Volleyball rally",
        alt: "Seedance 2.5 indoor volleyball rally",
        caption: "seedance-2.5 · 15s · 720p · 16:9. Audio is requested.",
      },
      scooter: {
        title: "Night scooter",
        alt: "Kling 3.0 Pro orbit around a scooter at a rainy night market",
        caption: "kling-v3-pro · 7s · 16:9. No rider in frame.",
      },
      peach: {
        title: "Peach splash",
        alt: "Happy Horse orbit of a peach splashing into water",
        caption: "happy-horse · 5s · 720p · 16:9.",
      },
      citrus: {
        title: "Juice spray",
        alt: "Kling 3.0 Pro push-in on orange juice spraying into a glass",
        caption: "kling-v3-pro · 5s · 16:9.",
      },
      skate: {
        title: "Skate park",
        alt: "Happy Horse skate clip with berryon.ai on a grip-tape stencil",
        caption:
          "happy-horse · 7s · 720p. A parked board’s grip tape reads berryon.ai. The other beats do not.",
      },
    },
    generatorTitle: "Generate one beat",
    generatorNote: `Opens on Kling 3.0 Pro, 6 seconds: ${trailerQuote} credits. A new account gets ${SIGNUP_BONUS_CREDITS} permanent credits once, so this beat stays inside that grant. Seedance 2.5 can hold the 15-second rally. Berryon does not cut beats together, add title cards, or mix a score.`,
    limitsTitle: "What a beat is",
    limits: [
      "One mp4. A trailer cut, end card, and music cue are not part of this run.",
      "16:9 is the frame these proofs use. Seedance also offers 21:9 on the canvas and in this form.",
      "Happy Horse can edit an existing clip on the canvas. This form does not upload video.",
    ],
    faqTitle: "Trailer beat FAQ",
    faqs: [
      [
        "Can Berryon export a full trailer?",
        "No. Each run is one beat. Title cards, a score, and a multi-shot cut are not generated here.",
      ],
      [
        "How long is a beat?",
        "The court, scooter, splash, and juice shots are 5–7 seconds on Kling or Happy Horse. The volleyball rally is 15 seconds on Seedance 2.5.",
      ],
      [
        "Does the sports clip include the crowd mix?",
        "Seedance 2.5 requests audio. Kling does not send an audio flag. There is no separate music upload.",
      ],
    ],
    relatedTitle: "Related",
    related: [
      ["AI film shots", "/ai-film-generator"],
      ["AI video generator", "/ai-video-generator"],
      ["Kling 3.0", "/kling-3-0"],
      ["Seedance 2.5", "/seedance-2-5"],
      ["Happy Horse", "/happy-horse"],
    ],
  },
};

const zh: Record<VideoIntentPageId, VideoIntentCopy> = {
  generator: {
    title: "AI 视频生成器：当前可跑的模型 | Berryon",
    description:
      "在 Berryon 上用 Seedance、Kling、Veo、Happy Horse、Grok 或 MiniMax 生成一条视频。每次一条。提交前能看到积分。",
    h1: "AI 视频生成器",
    eyebrow: "当前模型",
    lede: "选一个模型，写一个镜头，在这一页生成。",
    facts: "文生视频 · Seedance 2.5 最长 30 秒 · Kling 3–15 秒 · Veo 仅 4、6、8 秒",
    generateCta: "生成一条",
    canvasCta: "在画布打开这个镜头",
    creditsCta: "积分包",
    galleryTitle: "Berryon 已经跑过的成片",
    clips: {
      pottery: {
        title: "Seedance 2.5 · 陶艺",
        alt: "Seedance 2.5 陶艺工坊纪录片镜头",
        caption: "15 秒 · 720p · 16:9。一条连续镜头。Seedance 会请求声音。",
      },
      robot: {
        title: "Happy Horse · 园艺机器人",
        alt: "Happy Horse 小机器人播种",
        caption: "4 秒 · 720p · 16:9。",
      },
      workshop: {
        title: "Veo Fast · 工坊",
        alt: "Veo Fast 推进陶艺工坊",
        caption: "4 秒 · 16:9。Berryon 上的 Veo 没有分辨率控件。",
      },
      "citrus-soda": {
        title: "Veo · 柑橘汽水",
        alt: "Veo 推进琥珀色柑橘汽水瓶",
        caption: "4 秒 · 16:9。画面里没有可读品牌。",
      },
      terrarium: {
        title: "Veo Fast · 生态缸",
        alt: "Veo Fast 环绕玻璃生态缸",
        caption: "4 秒 · 16:9。",
      },
      "grok-mug": {
        title: "Grok · 杯子",
        alt: "Grok Imagine Video 白杯上印着 berryon.ai",
        caption: "6 秒 · 720p · 16:9。杯身印有可读的 berryon.ai。",
      },
      starter: {
        title: "4 秒起步",
        alt: "Seedance 1.5 Pro 把咖啡倒进陶瓷杯",
        caption: "4 秒 · 16:9。这个表单的起步价。",
      },
    },
    generatorTitle: "用当前模型生成",
    generatorNote: `表单调用 Berryon 的视频接口。默认 Seedance 1.5 Pro、4 秒，报价 ${generatorQuote} 积分。新账户一次性有 ${SIGNUP_BONUS_CREDITS} 永久积分，所以这一条在赠送额度之内。改模型、时长或分辨率后报价会变。15 秒陶艺成片仍在画廊里，是单独的预设。参考图和视频编辑在画布上。列表里的 Seedance 2.0 和 MiniMax H3 这一页没有单独样片。`,
    limitsTitle: "一次运行得到什么",
    limits: [
      "一次提交是一条 mp4。Berryon 不会拼接镜头、烧字幕或铺配乐。",
      "这个表单里的 Seedance 2.5 只有文生视频。Kling 3.0 Pro 是 3–15 秒。Veo 是 4、6 或 8 秒。",
      "Seedance 会发送声音开关。Kling、Veo、Happy Horse、Grok 和 MiniMax 不会。",
    ],
    faqTitle: "生成器问答",
    faqs: [
      [
        "能跑哪些模型？",
        "Seedance 2.5、Seedance 2.0、Seedance 1.5 Pro、Kling 3.0 Pro、Veo 3.1、Veo Fast、Happy Horse、Grok Imagine Video 1.5、MiniMax H3。",
      ],
      ["这里能上传首帧吗？", "不能。画布可以加首帧，部分模型还可以加尾帧或参考图。"],
      [
        "电影镜头和预告片节拍在哪？",
        "电影镜头在 AI 电影页。预告片节拍在 AI 电影预告片页。用的是同一批模型。",
      ],
    ],
    relatedTitle: "镜头类型和模型",
    related: [
      ["电影感镜头", "/ai-film-generator"],
      ["预告片节拍", "/ai-movie-trailer-generator"],
      ["Seedance 2.5", "/seedance-2-5"],
      ["Kling 3.0", "/kling-3-0"],
      ["Veo 3.1", "/veo-3-1"],
      ["Grok Imagine Video", "/grok-imagine-video"],
      ["MiniMax H3", "/minimax-h3"],
    ],
  },
  film: {
    title: "AI 电影生成器：一条电影感镜头 | Berryon",
    description:
      "用 Kling 或 Seedance 在 Berryon 生成一条电影感镜头。结果是单条视频，不是带剪辑、字幕和配乐的成片。",
    h1: "AI 电影生成器",
    eyebrow: "一条电影感镜头",
    lede: "山脊、纸鸢、纸船、锦鲤。每一格都是一条连续镜头。",
    facts: "单条成片 · Kling 3.0 Pro · Seedance 最长 30 秒 · 无字幕轨 · 无配乐",
    generateCta: "生成这个镜头",
    canvasCta: "在画布打开这个镜头",
    creditsCta: "积分包",
    galleryTitle: "Berryon 已经渲染的镜头",
    clips: {
      ridge: {
        title: "高山山脊",
        alt: "Kling 3.0 Pro 升起镜头里的雾气山脊和远处徒步者",
        caption: "kling-v3-pro · 6 秒 · 16:9。一次升起。",
      },
      kite: {
        title: "盐湖纸鸢",
        alt: "Kling 3.0 Pro 跟拍盐湖上的红色纸鸢",
        caption: "kling-v3-pro · 4 秒 · 16:9。",
      },
      boat: {
        title: "雨中纸船",
        alt: "Kling 3.0 Pro 跟拍雨水里的红纸船",
        caption: "kling-v3-pro · 5 秒 · 16:9。",
      },
      koi: {
        title: "银色锦鲤",
        alt: "Seedance 1.5 Pro 跟随水下银色锦鲤",
        caption: "seedance-v1.5-pro · 4 秒 · 16:9。这个模型会请求声音。",
      },
      ferry: {
        title: "轮渡甲板",
        alt: "Happy Horse 扫过轮渡甲板，救生圈上有 berryon.ai",
        caption: "happy-horse · 8 秒 · 720p。救生圈上是 berryon.ai。这一页的其他镜头没有这个标记。",
      },
    },
    generatorTitle: "生成一条镜头",
    generatorNote: `默认 Kling 3.0 Pro、6 秒，报价 ${filmQuote} 积分。新账户一次性有 ${SIGNUP_BONUS_CREDITS} 永久积分，所以这个镜头在赠送额度之内。换成 Seedance 2.5 可以做更长的单条，最长 30 秒。结果仍是一条视频：没有分切、没有字幕、没有配乐。`,
    limitsTitle: "这一页不会组装的东西",
    limits: [
      "没有多镜头时间轴。画布上的分镜表是文字，不是渲染好的电影。",
      "没有烧录的片名字幕。画面里的字只可能是模型自己画出来的。",
      "没有配乐轨。Seedance 可以请求原生声音。Kling 不发送声音开关。",
    ],
    faqTitle: "电影镜头问答",
    faqs: [
      [
        "会得到一部短片吗？",
        "得到的是一个镜头。Kling 3.0 Pro 最长 15 秒。Seedance 2.5 的单条最长 30 秒。把镜头剪到一起不在 Berryon 里完成。",
      ],
      [
        "风景镜头用哪个模型？",
        "山脊、纸鸢和纸船是 Kling 3.0 Pro。锦鲤是 Seedance 1.5 Pro。轮渡是 Happy Horse。",
      ],
      [
        "下一镜能接上这一镜吗？",
        "没有锁定的镜头序列。再描述同一个主体，或在画布上用一帧作为下一条的首帧。",
      ],
    ],
    relatedTitle: "相关",
    related: [
      ["AI 视频生成器", "/ai-video-generator"],
      ["预告片节拍", "/ai-movie-trailer-generator"],
      ["Kling 3.0", "/kling-3-0"],
      ["Seedance 2.5", "/seedance-2-5"],
      ["Veo 3.1", "/veo-3-1"],
    ],
  },
  trailer: {
    title: "AI 电影预告片生成器：一个节拍 | Berryon",
    description:
      "在 Berryon 用 AI 生成高张力预告片节拍镜头：覆盖体育对抗回合、夜戏环绕运镜与升格慢动作，一次输出一条电影感短镜头，支持在画布中继续串联剪辑。",
    h1: "AI 电影预告片生成器",
    eyebrow: "一个预告片节拍",
    lede: "一次突破、一次夜戏环绕、一次水花。节拍可以用。剪辑和音乐不在这一页。",
    facts: "单条成片 · 16:9 · Kling 或 Seedance 2.5 · 无片名卡 · 无配乐",
    generateCta: "生成这个节拍",
    canvasCta: "在画布打开这个节拍",
    creditsCta: "积分包",
    galleryTitle: "Berryon 已经渲染的节拍",
    clips: {
      court: {
        title: "球场突破",
        alt: "Kling 3.0 Pro 手持跟拍篮球交叉步",
        caption: "kling-v3-pro · 6 秒 · 16:9。",
      },
      volleyball: {
        title: "排球回合",
        alt: "Seedance 2.5 室内排球回合",
        caption: "seedance-2.5 · 15 秒 · 720p · 16:9。会请求声音。",
      },
      scooter: {
        title: "夜市滑板车",
        alt: "Kling 3.0 Pro 环绕雨夜市集里的滑板车",
        caption: "kling-v3-pro · 7 秒 · 16:9。画面里没有骑手。",
      },
      peach: {
        title: "桃子入水",
        alt: "Happy Horse 环绕桃子落入水面",
        caption: "happy-horse · 5 秒 · 720p · 16:9。",
      },
      citrus: {
        title: "橙汁喷溅",
        alt: "Kling 3.0 Pro 推进镜头里橙汁喷进玻璃杯",
        caption: "kling-v3-pro · 5 秒 · 16:9。",
      },
      skate: {
        title: "滑板场",
        alt: "Happy Horse 滑板镜头，防滑贴上有 berryon.ai",
        caption:
          "happy-horse · 7 秒 · 720p。停放滑板的防滑贴上是 berryon.ai。其他节拍没有这个标记。",
      },
    },
    generatorTitle: "生成一个节拍",
    generatorNote: `默认 Kling 3.0 Pro、6 秒，报价 ${trailerQuote} 积分。新账户一次性有 ${SIGNUP_BONUS_CREDITS} 永久积分，所以这个节拍在赠送额度之内。Seedance 2.5 可以撑住 15 秒的回合。Berryon 不会把节拍剪到一起，也不会加片名卡或混配乐。`,
    limitsTitle: "节拍指什么",
    limits: [
      "一条 mp4。预告片剪辑、片尾卡和音乐提示不在这次运行里。",
      "这些样片是 16:9。Seedance 在画布和这个表单里还可以选 21:9。",
      "Happy Horse 可以在画布上改一条已有视频。这个表单不上传视频。",
    ],
    faqTitle: "预告片节拍问答",
    faqs: [
      [
        "Berryon 能导出整条预告片吗？",
        "不能。每次是一个节拍。片名卡、配乐和多镜头剪辑都不会在这里生成。",
      ],
      [
        "一个节拍多长？",
        "球场、夜戏、水花和橙汁是 Kling 或 Happy Horse 的 5–7 秒。排球回合是 Seedance 2.5 的 15 秒。",
      ],
      [
        "体育镜头里有观众混音吗？",
        "Seedance 2.5 会请求声音。Kling 不发送声音开关。没有单独的音乐上传。",
      ],
    ],
    relatedTitle: "相关",
    related: [
      ["电影感镜头", "/ai-film-generator"],
      ["AI 视频生成器", "/ai-video-generator"],
      ["Kling 3.0", "/kling-3-0"],
      ["Seedance 2.5", "/seedance-2-5"],
      ["Happy Horse", "/happy-horse"],
    ],
  },
};

const copies: Record<"en" | "zh-CN", Record<VideoIntentPageId, VideoIntentCopy>> = {
  en,
  "zh-CN": zh,
};

export function getVideoIntentCopy(
  id: VideoIntentPageId,
  locale: MarketingLocale,
): VideoIntentCopy {
  if (locale === "zh-CN") return copies["zh-CN"][id];
  return copies.en[id];
}
