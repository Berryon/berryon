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
  title: "AI Megastructure Video Generator – Fly Through Impossible Cities | Berryon",
  description:
    "Generate AI megastructure video — cinematic fly-throughs of floating cities, orbital rings, and canyon megacities. Open the Berryon canvas with Seedance or Kling. Sign-in and credits required.",
  h1: "AI megastructure video: fly through impossible-scale cities",
  eyebrow: "AI video · megastructure fly-through · canvas",
  lede: "Lock the motion first: drone paths over floating cities, crane-ups through canyon megacities, orbital ring arcs. Generate short AI video on Berryon — then pull matching stills when you need a poster frame.",
  facts: "Video via Seedance / Kling · Stills via Seedream · Sign-in + credits",
  galleryTitle: "Frame stills from the megastructure set",
  galleryNote:
    "Same Seedream proofs as /megastructure — reuse for poster frames while video demos publish.",
  captions: {
    "floating-city": "Floating city flyby frame",
    "orbital-ring": "Orbital ring arc frame",
    "canyon-megacity": "Canyon crane-up frame",
    "desert-monument": "Desert monument approach",
    "underwater-tower": "Underwater tower ascent",
    "skybridge-district": "Skybridge district glide",
  },
  primaryCta: "Open canvas for AI video",
  secondaryCta: "Seedance 2.5 video",
  canvasCta: "Berryon canvas",
  plansCta: "Credits & plans",
  videoTitle: "Megastructure fly-through video",
  videoBody:
    "Berryon runs Seedance 2.5 and Kling 3.0 for short flybys, crane-ups, and impossible-scale city motion. Sign in, spend credits, start from a text brief or a still first frame.",
  stillTitle: "Need a still for the cut?",
  stillBody:
    "Cross-link to /megastructure for the six Seedream stills, or generate a matching frame on canvas before you animate.",
  creditsNote:
    "Generation needs a Berryon account and enough credits. Credits are reserved on submit and released if a run fails. This page does not invent free unlimited renders.",
  stepsTitle: "Ship a megastructure clip",
  steps: [
    {
      title: "Brief the camera move",
      body: "Name the structure, scale cue, light, and motion — flyby, crane-up, or orbit. Keep it 5–15 seconds.",
    },
    {
      title: "Run Seedance or Kling",
      body: "Open the canvas, sign in, and generate the clip. Use a still as first frame when you want continuity.",
    },
    {
      title: "Pull a poster still",
      body: "Grab a frame from /megastructure or regenerate with Seedream for thumbnails and social covers.",
    },
  ],
  faqTitle: "FAQ",
  faqs: [
    [
      "What is an AI megastructure video generator?",
      "A canvas workflow for short AI videos of impossible-scale architecture — floating cities, orbital rings, canyon megacities — not a dictionary definition page.",
    ],
    [
      "Which models make the video?",
      "Seedance 2.5 and Kling 3.0 on Berryon. Sign-in and credits apply. Stills can come from Seedream on the same account.",
    ],
    [
      "How is this different from /megastructure?",
      "/megastructure leads with stills and links into video. This slug locks AI video intent in the title and H1 for early-term occupy.",
    ],
    [
      "Do I need to sign in?",
      "Yes. Marketing pages show proofs and copy; generating spends credits after you sign in.",
    ],
  ],
  relatedTitle: "Related",
  related: [
    ["Megastructure stills", "/megastructure"],
    ["Seedance 2.5 video", "/seedance-2-5"],
    ["Kling 3.0", "/kling-3-0"],
    ["Seedream 5 Pro", "/seedream-5-pro"],
  ],
  deferredVideo:
    "Hero video demos for this slug are deferred — title and H1 stay video-first. Generate clips now on Seedance 2.5 or Kling 3.0; stills below are poster frames.",
};

const zh: Copy = {
  title: "巨构 AI 视频 / 巨型建筑 AI 视频生成 – 飞掠不可能尺度城市 | Berryon",
  description:
    "用 Berryon 生成巨构 AI 视频：漂浮城市飞掠、轨道环、峡谷巨城升起镜头。画布上跑 Seedance 或 Kling——需登录与积分。",
  h1: "巨构 AI 视频：飞掠不可能尺度的巨型建筑",
  eyebrow: "AI 视频 · 巨构飞掠 · 画布",
  lede: "先锁定运动：漂浮城市航拍路径、峡谷巨城升起、轨道环弧线。在 Berryon 生成短视频，需要封面时再取静帧。",
  facts: "视频 Seedance / Kling · 静帧 Seedream · 登录 + 积分",
  galleryTitle: "巨构视频用静帧样张",
  galleryNote: "与 /megastructure 共用 Seedream 样张，视频样片发布前可作封面帧。",
  captions: {
    "floating-city": "漂浮城市飞掠帧",
    "orbital-ring": "轨道环弧线帧",
    "canyon-megacity": "峡谷升起帧",
    "desert-monument": "沙漠纪念碑接近",
    "underwater-tower": "水下巨塔上升",
    "skybridge-district": "天桥城区滑行",
  },
  primaryCta: "打开画布做 AI 视频",
  secondaryCta: "Seedance 2.5 视频",
  canvasCta: "Berryon 画布",
  plansCta: "积分与套餐",
  videoTitle: "巨构飞掠短视频",
  videoBody:
    "Berryon 上可跑 Seedance 2.5 与 Kling 3.0，做飞掠、升起与不可能尺度城市场景。登录、扣积分，从文案或静帧首帧开跑。",
  stillTitle: "需要静帧封面？",
  stillBody: "可跳转 /megastructure 看六张 Seedream 静帧，或在画布再生成匹配帧再动画化。",
  creditsNote:
    "生成需要 Berryon 账号和足够积分。提交时预扣，失败会退回。本页不会假装无限免费出片。",
  stepsTitle: "做出一条巨构短片",
  steps: [
    {
      title: "写清机位运动",
      body: "结构、尺度参照、光线与运动——飞掠、升起或环绕。控制在 5–15 秒。",
    },
    {
      title: "跑 Seedance 或 Kling",
      body: "打开画布，登录后生成短片。需要连贯时把静帧当首帧。",
    },
    {
      title: "取封面静帧",
      body: "从 /megastructure 取材，或用 Seedream 再出一帧做缩略图与社交封面。",
    },
  ],
  faqTitle: "常见问题",
  faqs: [
    [
      "巨构 AI 视频生成器是做什么的？",
      "用来生成不可能尺度建筑的短视频——漂浮城市、轨道环、峡谷巨城——不是名词解释页。",
    ],
    [
      "视频用哪些模型？",
      "Berryon 上的 Seedance 2.5 与 Kling 3.0。需登录与积分。静帧可用同一账号的 Seedream。",
    ],
    [
      "和 /megastructure 有什么不同？",
      "/megastructure 以静帧为主再链到视频；本页在标题与 H1 锁定 AI 视频意图，占早期词。",
    ],
    ["一定要登录吗？", "要。落地页展示样张与说明；真正生成在登录后扣积分。"],
  ],
  relatedTitle: "相关",
  related: [
    ["巨构静帧", "/megastructure"],
    ["Seedance 2.5 视频", "/seedance-2-5"],
    ["Kling 3.0", "/kling-3-0"],
    ["Seedream 5 Pro", "/seedream-5-pro"],
  ],
  deferredVideo:
    "本 slug 的英雄视频样片暂缓——标题与 H1 仍以视频为先。现在可用 Seedance 2.5 或 Kling 3.0 生成；下方静帧可作封面。",
};

const ja: Copy = {
  ...en,
  title: "メガストラクチャー AI動画ジェネレーター – 不可能都市をフライスルー | Berryon",
  description:
    "浮遊都市や軌道リング、峡谷メガシティのシネマティックなフライスルーをAI動画で生成。Berryonキャンバスで Seedance / Kling — サインインとクレジットが必要です。",
  h1: "メガストラクチャー AI動画：不可能スケール都市をフライスルー",
  eyebrow: "AI動画 · メガストラクチャー · キャンバス",
  lede: "まず動き：浮遊都市のドローンパス、峡谷のクレーンアップ、軌道リングの弧。Berryonで短いAI動画を生成し、必要なら静止画を。",
  facts: "動画 Seedance / Kling · 静止画 Seedream · サインイン + クレジット",
  galleryTitle: "メガストラクチャー動画用フレーム静止画",
  galleryNote: "/megastructure と同じ Seedream サンプル。動画デモ公開前のポスター用。",
  captions: {
    "floating-city": "浮遊都市フライバイ枠",
    "orbital-ring": "軌道リング弧の枠",
    "canyon-megacity": "峡谷クレーンアップ枠",
    "desert-monument": "砂漠モニュメント接近",
    "underwater-tower": "水中タワー上昇",
    "skybridge-district": "スカイブリッジ滑走",
  },
  primaryCta: "キャンバスでAI動画",
  secondaryCta: "Seedance 2.5 動画",
  canvasCta: "Berryonキャンバス",
  plansCta: "クレジットとプラン",
  videoTitle: "メガストラクチャー・フライスルー動画",
  videoBody:
    "Seedance 2.5 と Kling 3.0 でフライバイやクレーンアップを生成。サインインとクレジットが必要です。",
  stillTitle: "静止画カバーが必要？",
  stillBody: "/megastructure の6枚を使うか、キャンバスで Seedream から合わせて生成。",
  creditsNote: "生成にはアカウントと十分なクレジットが必要です。失敗時は予約クレジットが戻ります。",
  stepsTitle: "クリップを出す",
  steps: [
    {
      title: "カメラ運動を書く",
      body: "構造・スケール・光・動き（フライバイ/クレーン/周回）。5–15秒。",
    },
    {
      title: "Seedance / Kling を実行",
      body: "キャンバスでサインインし生成。連続性には静止画を先頭フレームに。",
    },
    { title: "ポスター静止画", body: "/megastructure から取るか Seedream で再生成。" },
  ],
  faqTitle: "FAQ",
  faqs: [
    [
      "メガストラクチャー AI動画とは？",
      "巨大建築の短いAI動画を作るワークフローです。用語辞典ではありません。",
    ],
    ["どのモデル？", "Seedance 2.5 と Kling 3.0。クレジットが必要。静止画は Seedream も可。"],
    [
      "/megastructure との違いは？",
      "あちらは静止画先行。こちらはタイトル/H1でAI動画意図を固定します。",
    ],
    ["サインインは必要？", "はい。生成はサインイン後にクレジットを使います。"],
  ],
  relatedTitle: "関連",
  related: [
    ["メガストラクチャー静止画", "/megastructure"],
    ["Seedance 2.5 動画", "/seedance-2-5"],
    ["Kling 3.0", "/kling-3-0"],
    ["Seedream 5 Pro", "/seedream-5-pro"],
  ],
  deferredVideo:
    "ヒーロー動画デモは後回し — タイトルとH1は動画先行のまま。Seedance 2.5 / Kling 3.0 で今すぐ生成。下の静止画はポスター用。",
};

const ko: Copy = {
  ...en,
  title: "메가스트럭처 AI 영상 생성기 – 불가능한 도시를 플라이스루 | Berryon",
  description:
    "부유 도시·궤도 링·협곡 메가시티의 시네마틱 플라이스루 AI 영상을 Berryon 캔버스에서 Seedance/Kling으로 생성하세요. 로그인과 크레딧이 필요합니다.",
  h1: "메가스트럭처 AI 영상: 불가능한 스케일 도시를 플라이스루",
  eyebrow: "AI 영상 · 메가스트럭처 · 캔버스",
  lede: "먼저 움직임: 부유 도시 드론 경로, 협곡 크레인업, 궤도 링 아크. Berryon에서 짧은 AI 영상을 만들고, 필요하면 스틸을 가져오세요.",
  facts: "영상 Seedance / Kling · 스틸 Seedream · 로그인 + 크레딧",
  galleryTitle: "메가스트럭처 영상용 프레임 스틸",
  galleryNote: "/megastructure와 같은 Seedream 샘플. 영상 데모 공개 전 포스터용.",
  captions: {
    "floating-city": "부유 도시 플라이바이 프레임",
    "orbital-ring": "궤도 링 아크 프레임",
    "canyon-megacity": "협곡 크레인업 프레임",
    "desert-monument": "사막 기념비 접근",
    "underwater-tower": "수중 타워 상승",
    "skybridge-district": "스카이브리지 활주",
  },
  primaryCta: "캔버스에서 AI 영상",
  secondaryCta: "Seedance 2.5 영상",
  canvasCta: "Berryon 캔버스",
  plansCta: "크레딧과 플랜",
  videoTitle: "메가스트럭처 플라이스루 영상",
  videoBody:
    "Seedance 2.5와 Kling 3.0으로 플라이바이·크레인업을 생성합니다. 로그인과 크레딧이 필요합니다.",
  stillTitle: "스틸 커버가 필요하세요?",
  stillBody: "/megastructure 스틸 6장을 쓰거나 캔버스에서 Seedream으로 맞춰 생성하세요.",
  creditsNote: "생성에는 계정과 충분한 크레딧이 필요합니다. 실패 시 예약 크레딧이 반환됩니다.",
  stepsTitle: "클립 만들기",
  steps: [
    {
      title: "카메라 움직임을 적는다",
      body: "구조·스케일·빛·움직임(플라이바이/크레인/궤도). 5–15초.",
    },
    {
      title: "Seedance / Kling 실행",
      body: "캔버스에 로그인해 생성. 연속성은 스틸을 첫 프레임으로.",
    },
    { title: "포스터 스틸", body: "/megastructure에서 가져오거나 Seedream으로 재생성." },
  ],
  faqTitle: "FAQ",
  faqs: [
    [
      "메가스트럭처 AI 영상이란?",
      "초대형 건축의 짧은 AI 영상을 만드는 워크플로입니다. 용어 사전 페이지가 아닙니다.",
    ],
    ["어떤 모델인가요?", "Seedance 2.5와 Kling 3.0. 크레딧 필요. 스틸은 Seedream도 가능."],
    ["/megastructure와 차이는?", "그쪽은 스틸 우선. 이쪽은 제목/H1에 AI 영상 의도를 고정합니다."],
    ["로그인이 필요한가요?", "네. 생성은 로그인 후 크레딧을 사용합니다."],
  ],
  relatedTitle: "관련",
  related: [
    ["메가스트럭처 스틸", "/megastructure"],
    ["Seedance 2.5 영상", "/seedance-2-5"],
    ["Kling 3.0", "/kling-3-0"],
    ["Seedream 5 Pro", "/seedream-5-pro"],
  ],
  deferredVideo:
    "히어로 영상 데모는 보류 — 제목과 H1은 영상 우선 유지. 지금 Seedance 2.5 / Kling 3.0으로 생성. 아래 스틸은 포스터용.",
};

const copies = { en, "zh-CN": zh, ja, ko } as const satisfies Record<MarketingLocale, Copy>;

export const aiMegastructureVideoPageLocales = [
  "en",
  "zh-CN",
  "ja",
  "ko",
] as const satisfies readonly MarketingLocale[];

export function getAiMegastructureVideoCopy(locale: MarketingLocale): Copy {
  return copies[locale] ?? copies.en;
}
