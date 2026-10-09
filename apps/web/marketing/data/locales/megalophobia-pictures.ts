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
  stillTitle: string;
  stillBody: string;
  triggerTitle: string;
  triggerBody: string;
  creditsNote: string;
  stepsTitle: string;
  steps: Array<{ title: string; body: string }>;
  faqTitle: string;
  faqs: Array<[string, string]>;
  relatedTitle: string;
  related: Array<[string, string]>;
};

const en: Copy = {
  title: "Megalophobia Pictures – AI Generator for Vast-Scale Stills | Berryon",
  description:
    "Generate megalophobia pictures: AI stills of endless halls, crater megacities, deep shafts, and impossible architecture that trigger vast-scale awe. Open the Berryon canvas — sign-in and credits required. Not a phobia definition page.",
  h1: "Generate megalophobia pictures: vast-scale stills that hit awe",
  eyebrow: "Image · vast-scale stills · canvas",
  lede: "Pictures you feel megalophobia looking at — endless cathedral naves, crater megacity rims, orbital habitat interiors, desert monolith fields, deep mine shafts, submerged amphitheaters. Generate the still on Berryon; skip the encyclopedia definition.",
  facts: "Stills via Seedream · Sign-in + credits · Visual gallery first",
  galleryTitle: "Six megalophobia stills from Berryon",
  galleryNote:
    "Real Seedream 5.0 Pro runs for this lander — compositions tuned for fear of vastness, not the /megastructure set.",
  captions: {
    "endless-cathedral-nave": "Endless cathedral nave",
    "crater-megacity-rim": "Crater megacity rim",
    "orbital-habitat-interior": "Orbital habitat interior",
    "desert-monolith-field": "Desert monolith field",
    "deep-mine-shaft": "Deep mine shaft looking up",
    "submerged-amphitheater": "Submerged amphitheater",
  },
  primaryCta: "Open canvas to generate stills",
  secondaryCta: "Megastructure stills",
  canvasCta: "Berryon canvas",
  plansCta: "Credits & plans",
  stillTitle: "Still images first",
  stillBody:
    "Brief the space, vanishing point, scale cue, and light. Run Seedream on the canvas for a still that reads as impossible architecture — then animate later on /ai-megastructure-video if you want motion.",
  triggerTitle: "Vast-scale awe, not a definition",
  triggerBody:
    "This lander targets people searching megalophobia pictures / images who want visuals that trigger the feeling of standing inside something too large. We do not compete with encyclopedia pages for the head term megalophobia.",
  creditsNote:
    "Generation needs a Berryon account and enough credits. Credits are reserved on submit and released if a run fails. This page does not invent free unlimited renders.",
  stepsTitle: "Make a vast-scale still",
  steps: [
    {
      title: "Name the vastness cue",
      body: "Endless hall, crater rim, deep shaft, monolith field — pick a space where scale itself is the subject.",
    },
    {
      title: "Generate the still",
      body: "Open the canvas, sign in, and run Seedream. Check vanishing lines, haze, and tiny human-scale markers.",
    },
    {
      title: "Reuse or animate",
      body: "Keep the still for moodboards, or push the same scene into short video via Seedance / Kling.",
    },
  ],
  faqTitle: "FAQ",
  faqs: [
    [
      "Is this a megalophobia definition page?",
      "No. This is an AI still generator for vast-scale awe pictures — endless halls, deep shafts, impossible architecture — not an encyclopedia article about the phobia.",
    ],
    [
      "What models make the pictures?",
      "Seedream on the Berryon canvas for stills. Sign-in and credits apply. Short video of related megastructures lives on /ai-megastructure-video.",
    ],
    [
      "Do I need to sign in?",
      "Yes. Marketing pages show proofs and copy; generating spends credits after you sign in.",
    ],
  ],
  relatedTitle: "Related",
  related: [
    ["Megastructure stills", "/megastructure"],
    ["AI megastructure video", "/ai-megastructure-video"],
    ["Seedream 5 Pro", "/seedream-5-pro"],
    ["Seedance 2.5 video", "/seedance-2-5"],
  ],
};

const zh: Copy = {
  title: "巨物恐惧症图片 / 巨大空间 AI 静图生成器 | Berryon",
  description:
    "生成巨物恐惧症图片与巨大空间 AI 静图：无尽中殿、陨石坑巨城边缘、轨道栖息地内部、沙漠巨碑群、深矿井仰视、水下圆形剧场。打开 Berryon 画布——需登录与积分。不是百科释义页。",
  h1: "生成巨物恐惧症图片：巨大空间 AI 静图",
  eyebrow: "图片 · 巨大空间静图 · 画布",
  lede: "看了会感到「巨大」压迫感的静图——无尽主教堂中殿、陨石坑巨城边缘、轨道栖息地内部、沙漠巨碑田、深矿井仰视、水下圆形剧场。在 Berryon 里出图；不写百科定义。",
  facts: "静帧 Seedream · 登录 + 积分 · 先看图库",
  galleryTitle: "六张 Berryon 巨大空间静图",
  galleryNote:
    "本页为 Seedream 5.0 Pro 实跑样张，构图侧重「畏惧巨大」，与 /megastructure 套图不同。",
  captions: {
    "endless-cathedral-nave": "无尽主教堂中殿",
    "crater-megacity-rim": "陨石坑巨城边缘",
    "orbital-habitat-interior": "轨道栖息地内部",
    "desert-monolith-field": "沙漠巨碑田",
    "deep-mine-shaft": "深矿井仰视",
    "submerged-amphitheater": "水下圆形剧场",
  },
  primaryCta: "打开画布生成静图",
  secondaryCta: "巨构静帧",
  canvasCta: "Berryon 画布",
  plansCta: "积分与套餐",
  stillTitle: "先出静图",
  stillBody:
    "写清空间、消失点、尺度参照与光线。在画布用 Seedream 出静帧；若要动起来，再到 /ai-megastructure-video 用 Seedance / Kling。",
  triggerTitle: "巨大空间的压迫感，不是名词解释",
  triggerBody:
    "本页面向搜「巨物恐惧症图片 / images」的人，要的是能触发「站在过大空间里」感觉的视觉。我们不跟百科抢 megalophobia 头词。",
  creditsNote:
    "生成需要 Berryon 账号和足够积分。提交时预扣，失败会退回。本页不会假装无限免费出片。",
  stepsTitle: "做出巨大空间静图",
  steps: [
    { title: "选定巨大感线索", body: "无尽大厅、陨石坑边缘、深井、巨碑田——让尺度本身成为主体。" },
    { title: "生成静帧", body: "打开画布，登录后跑 Seedream。检查消失线、雾气与微小人物参照。" },
    { title: "复用或做成短视频", body: "留给情绪板，或把同一场景推进 Seedance / Kling 短片。" },
  ],
  faqTitle: "常见问题",
  faqs: [
    [
      "这是巨物恐惧症百科页吗？",
      "不是。这是巨大空间 AI 静图生成页——无尽大厅、深井、不可能建筑——不是名词解释。",
    ],
    [
      "用什么模型出图？",
      "画布上的 Seedream 出静帧，需登录与积分。相关巨构短视频见 /ai-megastructure-video。",
    ],
    ["一定要登录吗？", "要。落地页展示样张与说明；真正生成在登录后扣积分。"],
  ],
  relatedTitle: "相关",
  related: [
    ["巨构静帧", "/megastructure"],
    ["巨构 AI 视频", "/ai-megastructure-video"],
    ["Seedream 5 Pro", "/seedream-5-pro"],
    ["Seedance 2.5 视频", "/seedance-2-5"],
  ],
};

const ja: Copy = {
  ...en,
  title: "巨物恐怖症の画像 – 広大スケール静止画AIジェネレーター | Berryon",
  description:
    "終わりのない聖堂、クレーター都市の縁、軌道居住区内部、砂漠のモノリス群、深い立坑、水中円形劇場など、広大さそのものが主題の静止画を生成。Berryonキャンバス — サインインとクレジット必須。用語辞典ではありません。",
  h1: "巨物恐怖症の画像を生成：広大スケールの静止画",
  eyebrow: "画像 · 広大スケール静止画 · キャンバス",
  lede: "見て広大さを感じる画像——無限の身廊、クレーター縁、軌道居住区、砂漠モノリス、立坑の見上げ、水中円形劇場。定義文ではなくビジュアル先行。",
  facts: "静止画 Seedream · サインイン + クレジット · ギャラリー先行",
  galleryTitle: "Berryon の広大スケール静止画6点",
  galleryNote: "このページ用 Seedream 5.0 Pro 実生成。/megastructure セットとは別構図。",
  captions: {
    "endless-cathedral-nave": "終わりのない聖堂身廊",
    "crater-megacity-rim": "クレーターメガシティの縁",
    "orbital-habitat-interior": "軌道居住区内部",
    "desert-monolith-field": "砂漠のモノリス群",
    "deep-mine-shaft": "深い立坑を見上げる",
    "submerged-amphitheater": "水中円形劇場",
  },
  primaryCta: "キャンバスで静止画を生成",
  secondaryCta: "メガストラクチャー静止画",
  canvasCta: "Berryonキャンバス",
  plansCta: "クレジットとプラン",
  stillTitle: "まず静止画",
  stillBody:
    "空間・消失点・スケール・光を書いて Seedream で生成。動画は /ai-megastructure-video へ。",
  triggerTitle: "広大さの畏怖、用語解説ではない",
  triggerBody:
    "megalophobia pictures を探す人向けのビジュアル生成。百科事典の megalophobia 定義とは競合しません。",
  creditsNote: "生成にはアカウントと十分なクレジットが必要です。失敗時は予約クレジットが戻ります。",
  stepsTitle: "広大スケール静止画の作り方",
  steps: [
    { title: "広大さの手がかりを決める", body: "無限のホール、クレーター縁、立坑、モノリス群。" },
    { title: "静止画を生成", body: "キャンバスでサインインし Seedream を実行。" },
    { title: "再利用または動画化", body: "ムードボード用に残すか Seedance / Kling へ。" },
  ],
  faqTitle: "FAQ",
  faqs: [
    [
      "用語辞典ページですか？",
      "いいえ。広大スケール静止画のAI生成ページです。恐怖症の定義記事ではありません。",
    ],
    [
      "どのモデル？",
      "静止画は Seedream。サインインとクレジットが必要。関連動画は /ai-megastructure-video。",
    ],
    ["サインインは必要？", "はい。生成はサインイン後にクレジットを使います。"],
  ],
  relatedTitle: "関連",
  related: [
    ["メガストラクチャー静止画", "/megastructure"],
    ["AIメガストラクチャー動画", "/ai-megastructure-video"],
    ["Seedream 5 Pro", "/seedream-5-pro"],
    ["Seedance 2.5 動画", "/seedance-2-5"],
  ],
};

const ko: Copy = {
  ...en,
  title: "거대공포증 이미지 – 광대한 스케일 스틸 AI 생성기 | Berryon",
  description:
    "끝없는 성당 신랑, 운석 구덩이 메가시티 가장자리, 궤도 서식지 내부, 사막 모노리스 밭, 깊은 갱도를 올려다본 장면, 수중 원형 극장 등 광대함 그 자체가 주제인 스틸을 생성하세요. Berryon 캔버스 — 로그인과 크레딧 필요. 백과사전 정의 페이지가 아닙니다.",
  h1: "거대공포증 이미지 생성: 광대한 스케일 스틸",
  eyebrow: "이미지 · 광대 스케일 스틸 · 캔버스",
  lede: "보고 광대함을 느끼는 이미지——끝없는 신랑, 운석 구덩이 가장자리, 궤도 서식지, 사막 모노리스, 깊은 갱도, 수중 원형 극장. 정의문이 아니라 비주얼 우선.",
  facts: "스틸 Seedream · 로그인 + 크레딧 · 갤러리 우선",
  galleryTitle: "Berryon 광대 스케일 스틸 6장",
  galleryNote: "이 랜딩용 Seedream 5.0 Pro 실생성. /megastructure 세트와 다른 구도.",
  captions: {
    "endless-cathedral-nave": "끝없는 성당 신랑",
    "crater-megacity-rim": "운석 구덩이 메가시티 가장자리",
    "orbital-habitat-interior": "궤도 서식지 내부",
    "desert-monolith-field": "사막 모노리스 밭",
    "deep-mine-shaft": "깊은 갱도를 올려다봄",
    "submerged-amphitheater": "수중 원형 극장",
  },
  primaryCta: "캔버스에서 스틸 생성",
  secondaryCta: "메가스트럭처 스틸",
  canvasCta: "Berryon 캔버스",
  plansCta: "크레딧과 플랜",
  stillTitle: "먼저 스틸",
  stillBody: "공간·소실점·스케일·빛을 적어 Seedream으로 생성. 영상은 /ai-megastructure-video로.",
  triggerTitle: "광대함의 경외, 정의 페이지 아님",
  triggerBody:
    "megalophobia pictures를 찾는 사람을 위한 비주얼 생성. 백과사전 megalophobia 정의와 경쟁하지 않습니다.",
  creditsNote: "생성에는 계정과 충분한 크레딧이 필요합니다. 실패 시 예약 크레딧이 반환됩니다.",
  stepsTitle: "광대 스케일 스틸 만들기",
  steps: [
    {
      title: "광대함의 단서를 고른다",
      body: "끝없는 홀, 운석 구덩이 가장자리, 갱도, 모노리스 밭.",
    },
    { title: "스틸 생성", body: "캔버스에 로그인해 Seedream을 실행합니다." },
    { title: "재사용 또는 영상화", body: "무드보드로 두거나 Seedance / Kling으로 옮깁니다." },
  ],
  faqTitle: "FAQ",
  faqs: [
    [
      "백과사전 페이지인가요?",
      "아니요. 광대 스케일 스틸 AI 생성 페이지입니다. 공포증 정의 기사가 아닙니다.",
    ],
    [
      "어떤 모델인가요?",
      "스틸은 Seedream. 로그인과 크레딧 필요. 관련 영상은 /ai-megastructure-video.",
    ],
    ["로그인이 필요한가요?", "네. 생성은 로그인 후 크레딧을 사용합니다."],
  ],
  relatedTitle: "관련",
  related: [
    ["메가스트럭처 스틸", "/megastructure"],
    ["AI 메가스트럭처 영상", "/ai-megastructure-video"],
    ["Seedream 5 Pro", "/seedream-5-pro"],
    ["Seedance 2.5 영상", "/seedance-2-5"],
  ],
};

const copies = { en, "zh-CN": zh, ja, ko } as const satisfies Record<MarketingLocale, Copy>;

export const megalophobiaPicturesPageLocales = [
  "en",
  "zh-CN",
  "ja",
  "ko",
] as const satisfies readonly MarketingLocale[];

export function getMegalophobiaPicturesCopy(locale: MarketingLocale): Copy {
  return copies[locale] ?? copies.en;
}
