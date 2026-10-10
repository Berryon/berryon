import type { MarketingLocale } from "../../lib/i18n";

type Copy = {
  title: string;
  description: string;
  h1: string;
  eyebrow: string;
  lede: string;
  facts: string;
  galleryTitle: string;
  galleryNote: string;
  captions: Record<string, string>;
  primaryCta: string;
  secondaryCta: string;
  canvasCta: string;
  plansCta: string;
  videoTitle: string;
  videoBody: string;
  stillTitle: string;
  stillBody: string;
  creditsNote: string;
  stepsTitle: string;
  steps: Array<{ title: string; body: string }>;
  faqTitle: string;
  faqs: Array<[string, string]>;
  relatedTitle: string;
  related: Array<[string, string]>;
  deferredVideo: string;
};

const en: Copy = {
  title: "Chinese Megastructure AI Generator – 中式巨构 Stills & Video | Berryon",
  description:
    "Generate Chinese megastructure stills and short AI video — cliff palaces with flying eaves, sky louge pavilions, mountain temple cities, jade cloud bridges. Open the Berryon canvas — sign-in and credits required.",
  h1: "Chinese megastructure stills and short AI video",
  eyebrow: "中式巨构 · image + video · canvas",
  lede: "Lead with the picture: cliff palaces, 空中楼阁 sky louge, mountain temple cities, jade bridges in mist, Silk Road fortresses, submerged palace halls. Generate stills in Berryon, then animate a flyby with Seedance or Kling.",
  facts: "Stills via Seedream · Video via Seedance / Kling · Sign-in + credits",
  galleryTitle: "Six Chinese megastructure stills from Berryon",
  galleryNote: "Real Seedream 5.0 Pro runs published for this lander — not stock art.",
  captions: {
    "cliff-palace": "Cliff palace with flying eaves",
    "sky-louge": "Sky louge among clouds",
    "mountain-temple-city": "Mountain temple city",
    "cloud-jade-bridge": "Cloud jade bridge",
    "silk-road-fortress": "Silk Road fortress",
    "submerged-palace": "Submerged palace",
  },
  primaryCta: "Open canvas to generate",
  secondaryCta: "Make a megastructure video",
  canvasCta: "Berryon canvas",
  plansCta: "Credits & plans",
  videoTitle: "Short Chinese megastructure video clips",
  videoBody:
    "Berryon runs Seedance 2.5 and Kling 3.0 for TikTok-style flybys, crane-ups, and vast Chinese megastructure motion. Sign in, spend credits, and start from a still or a text brief.",
  stillTitle: "Chinese megastructure stills first",
  stillBody:
    "Describe the structure, flying eaves, mist, scale cue, and camera. Generate a still with Seedream on the canvas, then push the same scene into a short clip.",
  creditsNote:
    "Generation needs a Berryon account and enough credits. Credits are reserved on submit and released if a run fails. This page does not invent free unlimited renders.",
  stepsTitle: "From still to clip",
  steps: [
    {
      title: "Pick a 中式巨构 beat",
      body: "Cliff palace, sky louge, mountain temple city, jade bridge, Silk Road fortress, or submerged palace — name the scale cue and the light.",
    },
    {
      title: "Generate the still",
      body: "Open the canvas, sign in, and run Seedream (or GPT Image). Inspect eaves, mist, and human-scale markers.",
    },
    {
      title: "Animate with Seedance or Kling",
      body: "Use the still as a first frame or rewrite the brief as a 5–15s flyby. Review motion before posting.",
    },
  ],
  faqTitle: "FAQ",
  faqs: [
    [
      "What is a Chinese megastructure AI generator?",
      "A page and canvas workflow for generating impossible-scale traditional Chinese architecture images and short videos — cliff palaces, sky louge, mountain temple cities — not a dictionary of the term.",
    ],
    [
      "Can Berryon make megastructure video as well as stills?",
      "Yes. Stills come from image models such as Seedream. Short clips use Seedance or Kling on the same account. Sign-in and credits apply to both.",
    ],
    [
      "Do I need to sign in?",
      "Yes. Marketing pages show proofs and copy; generating spends credits after you sign in.",
    ],
    [
      "Is megalophobia covered here?",
      "Not yet. This lander targets Chinese megastructure visuals and video. A later image-side lander may cover megalophobia separately.",
    ],
  ],
  relatedTitle: "Related",
  related: [
    ["Seedance 2.5 video", "/seedance-2-5"],
    ["Kling 3.0", "/kling-3-0"],
    ["Seedream 5 Pro", "/seedream-5-pro"],
    ["GPT Image 2.5", "/gpt-image-2-5"],
  ],
  deferredVideo:
    "Hero video demos for this slug are deferred — stills lead. Use Seedance 2.5 or Kling 3.0 to generate clips now.",
};

const zh: Copy = {
  title: "中式巨构 AI 生成器：飞檐楼阁与山水庙城静帧 / 短视频 | Berryon",
  description:
    "用 Berryon 生成中式巨构静帧与短视频：悬崖宫殿、空中楼阁、山水庙城、云中玉桥、丝路要塞、水下宫殿。打开画布即可开跑——需登录与积分。",
  h1: "中式巨构静帧与 AI 短视频",
  eyebrow: "中式巨构 · 图片 + 视频 · 画布",
  lede: "先看图：悬崖宫殿、空中楼阁、山水庙城、云雾玉桥、丝路要塞、水下宫殿。在 Berryon 里出静帧，再用 Seedance 或 Kling 做成短飞掠镜头。",
  facts: "静帧 Seedream · 视频 Seedance / Kling · 登录 + 积分",
  galleryTitle: "六张 Berryon 中式巨构静帧",
  galleryNote: "本页为 Seedream 5.0 Pro 实跑样张，不是图库素材。",
  captions: {
    "cliff-palace": "悬崖宫殿 · 飞檐",
    "sky-louge": "空中楼阁",
    "mountain-temple-city": "山水庙城",
    "cloud-jade-bridge": "云中玉桥",
    "silk-road-fortress": "丝路要塞",
    "submerged-palace": "水下宫殿",
  },
  primaryCta: "打开画布生成",
  secondaryCta: "去做巨构短视频",
  canvasCta: "Berryon 画布",
  plansCta: "积分与套餐",
  videoTitle: "中式巨构短视频",
  videoBody:
    "Berryon 上可跑 Seedance 2.5 与 Kling 3.0，做 TikTok 风格飞掠、升起镜头与中式巨构城市场景。登录、扣积分，从静帧或文案开跑。",
  stillTitle: "先出中式巨构静帧",
  stillBody:
    "写清飞檐、楼阁、雾气、尺度参照与机位。在画布用 Seedream（或 GPT Image）出图，再把同一场景推进短视频。",
  creditsNote:
    "生成需要 Berryon 账号和足够积分。提交时预扣，失败会退回。本页不会假装无限免费出片。",
  stepsTitle: "从静帧到短片",
  steps: [
    {
      title: "选定中式巨构镜头",
      body: "悬崖宫殿、空中楼阁、山水庙城、玉桥、丝路要塞或水下宫殿——写清尺度参照和光线。",
    },
    { title: "生成静帧", body: "打开画布，登录后跑 Seedream。检查飞檐、雾气与人物尺度标记。" },
    {
      title: "用 Seedance 或 Kling 动起来",
      body: "把静帧当首帧，或改写成 5–15 秒飞掠。发布前先看运动是否干净。",
    },
  ],
  faqTitle: "常见问题",
  faqs: [
    [
      "中式巨构 AI 生成器是做什么的？",
      "用来生成不可能尺度的中式建筑图片和短视频——悬崖宫殿、空中楼阁、山水庙城——不是名词解释页。",
    ],
    [
      "Berryon 能同时做巨构图片和视频吗？",
      "可以。静帧走 Seedream 等图片模型；短视频走 Seedance 或 Kling。两者都要登录与积分。",
    ],
    ["一定要登录吗？", "要。落地页展示样张与说明；真正生成在登录后扣积分。"],
    [
      "本页包含巨物恐惧症（megalophobia）吗？",
      "暂不。本页只做中式巨构视觉与视频；巨物恐惧症会另开落地页。",
    ],
  ],
  relatedTitle: "相关",
  related: [
    ["Seedance 2.5 视频", "/seedance-2-5"],
    ["Kling 3.0", "/kling-3-0"],
    ["Seedream 5 Pro", "/seedream-5-pro"],
    ["GPT Image 2.5", "/gpt-image-2-5"],
  ],
  deferredVideo:
    "本 slug 的英雄视频样片暂缓，先上静帧。现在可用 Seedance 2.5 或 Kling 3.0 生成短片。",
};

const ja: Copy = {
  ...en,
  title: "中華風メガストラクチャー AIジェネレーター – 中式巨构の静止画と動画 | Berryon",
  description:
    "崖の宮殿、空中楼閣、山岳寺院都市など中華風巨大建築の静止画と短いAI動画を生成。Berryonキャンバスで実行 — サインインとクレジットが必要です。",
  h1: "中華風メガストラクチャー静止画と短いAI動画",
  eyebrow: "中式巨构 · 画像 + 動画 · キャンバス",
  lede: "ビジュアル先行：崖の宮殿、空中楼閣、山岳寺院都市、雲の玉橋。静止画を出したあと Seedance / Kling でフライバイを。",
  facts: "静止画 Seedream · 動画 Seedance / Kling · サインイン + クレジット",
  galleryTitle: "Berryon の中華風メガストラクチャー静止画6点",
  galleryNote: "このページ用の Seedream 5.0 Pro 実生成です。",
  captions: {
    "cliff-palace": "崖の宮殿 · 飛檐",
    "sky-louge": "空中楼閣",
    "mountain-temple-city": "山岳寺院都市",
    "cloud-jade-bridge": "雲の玉橋",
    "silk-road-fortress": "シルクロード要塞",
    "submerged-palace": "水中宮殿",
  },
  primaryCta: "キャンバスで生成",
  secondaryCta: "メガストラクチャー動画へ",
  canvasCta: "Berryonキャンバス",
  plansCta: "クレジットとプラン",
  videoTitle: "短い中華風メガストラクチャー動画",
  videoBody:
    "Seedance 2.5 と Kling 3.0 でフライバイやクレーンアップを生成。サインインとクレジットが必要です。",
  stillTitle: "まず静止画",
  stillBody: "飛檐・楼閣・霧・スケール・カメラを書いて Seedream で生成し、同じシーンを短尺動画へ。",
  creditsNote: "生成にはアカウントと十分なクレジットが必要です。失敗時は予約クレジットが戻ります。",
  stepsTitle: "静止画からクリップへ",
  steps: [
    {
      title: "被写体を決める",
      body: "崖の宮殿・空中楼閣・山岳寺院など、スケールの手がかりと光を書く。",
    },
    { title: "静止画を生成", body: "キャンバスでサインインし Seedream を実行。" },
    {
      title: "Seedance / Kling で動かす",
      body: "静止画を先頭フレームにするか、5–15秒のブリーフに書き換える。",
    },
  ],
  faqTitle: "FAQ",
  faqs: [
    [
      "中華風メガストラクチャー AI とは？",
      "中華風巨大建築の画像と短尺動画を作るワークフローです。用語辞典ではありません。",
    ],
    [
      "動画も作れますか？",
      "はい。静止画は Seedream、短尺は Seedance / Kling。どちらもクレジットが必要です。",
    ],
    ["サインインは必要？", "はい。生成はサインイン後にクレジットを使います。"],
    [
      "巨物恐怖症ページですか？",
      "いいえ。中華風メガストラクチャー視覚と動画のみ。巨物恐怖症は後続ページ予定です。",
    ],
  ],
  relatedTitle: "関連",
  deferredVideo:
    "このスラッグのヒーロー動画デモは後回し。いまは Seedance 2.5 / Kling 3.0 で生成してください。",
};

const ko: Copy = {
  ...en,
  title: "중국풍 메가스트럭처 AI 생성기 – 중식거구 스틸과 영상 | Berryon",
  description:
    "절벽 궁전, 공중누각, 산악 사원 도시 등 중국풍 초대형 건축 스틸과 짧은 AI 영상을 Berryon 캔버스에서 생성하세요. 로그인과 크레딧이 필요합니다.",
  h1: "중국풍 메가스트럭처 스틸과 짧은 AI 영상",
  eyebrow: "중식거구 · 이미지 + 영상 · 캔버스",
  lede: "비주얼 먼저: 절벽 궁전, 공중누각, 산악 사원 도시, 구름 옥교. 스틸을 만든 뒤 Seedance / Kling으로 플라이바이 클립을 만드세요.",
  facts: "스틸 Seedream · 영상 Seedance / Kling · 로그인 + 크레딧",
  galleryTitle: "Berryon 중국풍 메가스트럭처 스틸 6장",
  galleryNote: "이 랜딩용 Seedream 5.0 Pro 실생성본입니다.",
  captions: {
    "cliff-palace": "절벽 궁전 · 비첨",
    "sky-louge": "공중누각",
    "mountain-temple-city": "산악 사원 도시",
    "cloud-jade-bridge": "구름 옥교",
    "silk-road-fortress": "실크로드 요새",
    "submerged-palace": "수중 궁전",
  },
  primaryCta: "캔버스에서 생성",
  secondaryCta: "메가스트럭처 영상 만들기",
  canvasCta: "Berryon 캔버스",
  plansCta: "크레딧과 플랜",
  videoTitle: "짧은 중국풍 메가스트럭처 영상",
  videoBody:
    "Seedance 2.5와 Kling 3.0으로 플라이바이·크레인업을 생성합니다. 로그인과 크레딧이 필요합니다.",
  stillTitle: "먼저 스틸",
  stillBody:
    "비첨·누각·안개·스케일·카메라를 적어 Seedream으로 생성한 뒤 같은 장면을 짧은 영상으로 옮기세요.",
  creditsNote: "생성에는 계정과 충분한 크레딧이 필요합니다. 실패 시 예약 크레딧이 반환됩니다.",
  stepsTitle: "스틸에서 클립으로",
  steps: [
    {
      title: "장면을 고른다",
      body: "절벽 궁전·공중누각·산악 사원 등 스케일 단서와 빛을 적습니다.",
    },
    { title: "스틸 생성", body: "캔버스에 로그인해 Seedream을 실행합니다." },
    {
      title: "Seedance / Kling으로 움직이기",
      body: "스틸을 첫 프레임으로 쓰거나 5–15초 브리프로 다시 씁니다.",
    },
  ],
  faqTitle: "FAQ",
  faqs: [
    [
      "중국풍 메가스트럭처 AI란?",
      "중국풍 초대형 건축 이미지와 짧은 영상을 만드는 워크플로입니다. 용어 사전 페이지가 아닙니다.",
    ],
    [
      "영상도 되나요?",
      "네. 스틸은 Seedream, 짧은 영상은 Seedance/Kling. 둘 다 크레딧이 필요합니다.",
    ],
    ["로그인이 필요한가요?", "네. 생성은 로그인 후 크레딧을 사용합니다."],
    ["거대공포증 페이지인가요?", "아니요. 중국풍 메가스트럭처 비주얼과 영상만 다룹니다."],
  ],
  relatedTitle: "관련",
  deferredVideo:
    "이 슬러그의 히어로 영상 데모는 보류. 지금 Seedance 2.5 / Kling 3.0으로 생성하세요.",
};

const copies = { en, "zh-CN": zh, ja, ko } as const satisfies Record<MarketingLocale, Copy>;

export const megastructurePageLocales = [
  "en",
  "zh-CN",
  "ja",
  "ko",
] as const satisfies readonly MarketingLocale[];

export function getMegastructureCopy(locale: MarketingLocale): Copy {
  return copies[locale] ?? copies.en;
}
