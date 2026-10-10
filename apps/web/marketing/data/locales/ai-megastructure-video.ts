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
  title: "AI Chinese Megastructure Video – Fly Through 中式巨构 | Berryon",
  description:
    "Generate AI Chinese megastructure video — cinematic fly-throughs of cliff palaces, sky louge pavilions, and mountain temple cities. Open the Berryon canvas with Seedance or Kling. Sign-in and credits required.",
  h1: "AI Chinese megastructure video: fly through 中式巨构",
  eyebrow: "AI video · 中式巨构 fly-through · canvas",
  lede: "Lock the motion first: drone paths over cliff palaces with flying eaves, crane-ups through mountain temple cities, glides across cloud jade bridges. Generate short AI video on Berryon — then pull matching stills when you need a poster frame.",
  facts: "Video via Seedance / Kling · Stills via Seedream · Sign-in + credits",
  galleryTitle: "Frame stills from the Chinese megastructure set",
  galleryNote:
    "Same Seedream 中式巨构 proofs as /megastructure — reuse for poster frames while video demos publish.",
  captions: {
    "cliff-palace": "Cliff palace flyby frame",
    "sky-louge": "Sky louge glide frame",
    "mountain-temple-city": "Mountain temple crane-up",
    "cloud-jade-bridge": "Cloud jade bridge approach",
    "silk-road-fortress": "Silk Road fortress approach",
    "submerged-palace": "Submerged palace ascent",
  },
  primaryCta: "Open canvas for AI video",
  secondaryCta: "Seedance 2.5 video",
  canvasCta: "Berryon canvas",
  plansCta: "Credits & plans",
  videoTitle: "Chinese megastructure fly-through video",
  videoBody:
    "Berryon runs Seedance 2.5 and Kling 3.0 for short flybys, crane-ups, and vast Chinese megastructure motion. Sign in, spend credits, start from a text brief or a still first frame.",
  stillTitle: "Need a still for the cut?",
  stillBody:
    "Cross-link to /megastructure for the six Seedream 中式巨构 stills, or generate a matching frame on canvas before you animate.",
  creditsNote:
    "Generation needs a Berryon account and enough credits. Credits are reserved on submit and released if a run fails. This page does not invent free unlimited renders.",
  stepsTitle: "Ship a Chinese megastructure clip",
  steps: [
    {
      title: "Brief the camera move",
      body: "Name the structure, flying eaves, mist, scale cue, and motion — flyby, crane-up, or glide. Keep it 5–15 seconds.",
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
      "What is an AI Chinese megastructure video generator?",
      "A canvas workflow for short AI videos of impossible-scale traditional Chinese architecture — cliff palaces, sky louge, mountain temple cities — not a dictionary definition page.",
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
  title: "中式巨构 AI 视频生成 – 飞掠飞檐楼阁与山水庙城 | Berryon",
  description:
    "用 Berryon 生成中式巨构 AI 视频：悬崖宫殿飞掠、空中楼阁、山水庙城升起镜头。画布上跑 Seedance 或 Kling——需登录与积分。",
  h1: "中式巨构 AI 视频：飞掠飞檐楼阁与山水庙城",
  eyebrow: "AI 视频 · 中式巨构飞掠 · 画布",
  lede: "先锁定运动：悬崖宫殿航拍路径、山水庙城升起、云中玉桥滑行。在 Berryon 生成短视频，需要封面时再取静帧。",
  facts: "视频 Seedance / Kling · 静帧 Seedream · 登录 + 积分",
  galleryTitle: "中式巨构视频用静帧样张",
  galleryNote: "与 /megastructure 共用 Seedream 中式巨构样张，视频样片发布前可作封面帧。",
  captions: {
    "cliff-palace": "悬崖宫殿飞掠帧",
    "sky-louge": "空中楼阁滑行帧",
    "mountain-temple-city": "山水庙城升起帧",
    "cloud-jade-bridge": "云中玉桥接近帧",
    "silk-road-fortress": "丝路要塞接近帧",
    "submerged-palace": "水下宫殿上升帧",
  },
  primaryCta: "打开画布做 AI 视频",
  secondaryCta: "Seedance 2.5 视频",
  canvasCta: "Berryon 画布",
  plansCta: "积分与套餐",
  videoTitle: "中式巨构飞掠视频",
  videoBody:
    "Berryon 上可跑 Seedance 2.5 与 Kling 3.0，做短飞掠、升起镜头与中式巨构运动。登录、扣积分，从文案或静帧首帧开跑。",
  stillTitle: "需要封面静帧？",
  stillBody: "去 /megastructure 取六张 Seedream 中式巨构静帧，或在画布再生成匹配帧再动画。",
  creditsNote:
    "生成需要 Berryon 账号和足够积分。提交时预扣，失败会退回。本页不会假装无限免费出片。",
  stepsTitle: "做出一条中式巨构短片",
  steps: [
    {
      title: "写清机位运动",
      body: "写清结构、飞檐、雾气、尺度参照与运动——飞掠、升起或滑行。控制在 5–15 秒。",
    },
    {
      title: "跑 Seedance 或 Kling",
      body: "打开画布，登录后生成短片。需要连贯时用静帧当首帧。",
    },
    {
      title: "取封面静帧",
      body: "从 /megastructure 取帧，或用 Seedream 再生成缩略图与社交封面。",
    },
  ],
  faqTitle: "常见问题",
  faqs: [
    [
      "中式巨构 AI 视频生成器是做什么的？",
      "用来生成不可能尺度中式建筑的短视频——悬崖宫殿、空中楼阁、山水庙城——不是名词解释页。",
    ],
    [
      "用哪些模型出视频？",
      "Berryon 上的 Seedance 2.5 与 Kling 3.0。需登录与积分。静帧可用同一账号的 Seedream。",
    ],
    [
      "和 /megastructure 有何不同？",
      "/megastructure 以静帧为主再链到视频；本页标题与 H1 锁定 AI 视频意图，抢占词条。",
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
  title: "中華風メガストラクチャー AI動画 – 中式巨构フライスルー | Berryon",
  description:
    "崖の宮殿、空中楼閣、山岳寺院都市など中華風巨大建築の短いAI動画を生成。Berryonキャンバスで Seedance / Kling を実行 — サインインとクレジットが必要です。",
  h1: "中華風メガストラクチャーAI動画：中式巨构を飛び抜ける",
  eyebrow: "AI動画 · 中式巨构フライスルー · キャンバス",
  lede: "まず動きを決める：崖の宮殿のドローン経路、山岳寺院都市のクレーンアップ、雲の玉橋の滑走。Berryonで短尺AI動画を出し、ポスターが必要なら静止画を。",
  facts: "動画 Seedance / Kling · 静止画 Seedream · サインイン + クレジット",
  galleryTitle: "中華風メガストラクチャーのフレーム静止画",
  galleryNote: "/megastructure と同じ Seedream 中式巨构証明をポスターに再利用。",
  captions: {
    "cliff-palace": "崖の宮殿フライバイ",
    "sky-louge": "空中楼閣グライド",
    "mountain-temple-city": "山岳寺院クレーンアップ",
    "cloud-jade-bridge": "雲の玉橋アプローチ",
    "silk-road-fortress": "シルクロード要塞",
    "submerged-palace": "水中宮殿上昇",
  },
  primaryCta: "キャンバスでAI動画",
  secondaryCta: "Seedance 2.5 動画",
  canvasCta: "Berryonキャンバス",
  plansCta: "クレジットとプラン",
  videoTitle: "中華風メガストラクチャー・フライスルー動画",
  videoBody:
    "Seedance 2.5 と Kling 3.0 で短いフライバイやクレーンアップを生成。サインインとクレジットが必要です。",
  stillTitle: "カット用の静止画は？",
  stillBody: "/megastructure の6点を使うか、キャンバスでマッチするフレームを生成してから動画化。",
  creditsNote: "生成にはアカウントと十分なクレジットが必要です。失敗時は予約クレジットが戻ります。",
  stepsTitle: "中華風メガストラクチャー短尺を出す",
  steps: [
    {
      title: "カメラワークを書く",
      body: "構造・飛檐・霧・スケール・動き（フライバイ / クレーン / グライド）を 5–15 秒で。",
    },
    {
      title: "Seedance / Kling を実行",
      body: "キャンバスでサインインし生成。連続性には静止画を先頭フレームに。",
    },
    {
      title: "ポスター静止画を取る",
      body: "/megastructure から取るか Seedream で再生成。",
    },
  ],
  faqTitle: "FAQ",
  faqs: [
    [
      "中華風メガストラクチャーAI動画とは？",
      "中華風巨大建築の短尺AI動画を作るワークフローです。用語辞典ではありません。",
    ],
    [
      "どのモデル？",
      "Seedance 2.5 と Kling 3.0。静止画は Seedream。どちらもクレジットが必要です。",
    ],
    [
      "/megastructure との違いは？",
      "/megastructure は静止画先行。本スラッグはタイトルとH1でAI動画意図を固定します。",
    ],
    ["サインインは必要？", "はい。生成はサインイン後にクレジットを使います。"],
  ],
  relatedTitle: "関連",
  deferredVideo:
    "ヒーロー動画デモは後回し。タイトルとH1は動画先行のまま。いま Seedance 2.5 / Kling 3.0 で生成し、下の静止画をポスターに。",
};

const ko: Copy = {
  ...en,
  title: "중국풍 메가스트럭처 AI 영상 – 중식거구 플라이스루 | Berryon",
  description:
    "절벽 궁전, 공중누각, 산악 사원 도시 등 중국풍 초대형 건축의 짧은 AI 영상을 Berryon 캔버스에서 Seedance/Kling으로 생성하세요. 로그인과 크레딧이 필요합니다.",
  h1: "중국풍 메가스트럭처 AI 영상: 중식거구를 날아다니기",
  eyebrow: "AI 영상 · 중식거구 플라이스루 · 캔버스",
  lede: "먼저 움직임을 잡으세요: 절벽 궁전 드론 경로, 산악 사원 크레인업, 구름 옥교 활공. Berryon에서 짧은 AI 영상을 만든 뒤 포스터가 필요하면 스틸을 가져오세요.",
  facts: "영상 Seedance / Kling · 스틸 Seedream · 로그인 + 크레딧",
  galleryTitle: "중국풍 메가스트럭처 프레임 스틸",
  galleryNote: "/megastructure와 같은 Seedream 중식거구 증명을 포스터로 재사용합니다.",
  captions: {
    "cliff-palace": "절벽 궁전 플라이바이",
    "sky-louge": "공중누각 활공",
    "mountain-temple-city": "산악 사원 크레인업",
    "cloud-jade-bridge": "구름 옥교 접근",
    "silk-road-fortress": "실크로드 요새",
    "submerged-palace": "수중 궁전 상승",
  },
  primaryCta: "캔버스에서 AI 영상",
  secondaryCta: "Seedance 2.5 영상",
  canvasCta: "Berryon 캔버스",
  plansCta: "크레딧과 플랜",
  videoTitle: "중국풍 메가스트럭처 플라이스루 영상",
  videoBody:
    "Seedance 2.5와 Kling 3.0으로 짧은 플라이바이·크레인업을 생성합니다. 로그인과 크레딧이 필요합니다.",
  stillTitle: "컷용 스틸이 필요하세요?",
  stillBody: "/megastructure의 6장을 쓰거나 캔버스에서 맞는 프레임을 만든 뒤 애니메이션하세요.",
  creditsNote: "생성에는 계정과 충분한 크레딧이 필요합니다. 실패 시 예약 크레딧이 반환됩니다.",
  stepsTitle: "중국풍 메가스트럭처 클립 만들기",
  steps: [
    {
      title: "카메라 움직임을 적는다",
      body: "구조·비첨·안개·스케일·움직임(플라이바이/크레인/활공)을 5–15초로.",
    },
    {
      title: "Seedance / Kling 실행",
      body: "캔버스에 로그인해 생성. 연속성이 필요하면 스틸을 첫 프레임으로.",
    },
    {
      title: "포스터 스틸 가져오기",
      body: "/megastructure에서 가져오거나 Seedream으로 다시 생성.",
    },
  ],
  faqTitle: "FAQ",
  faqs: [
    [
      "중국풍 메가스트럭처 AI 영상이란?",
      "중국풍 초대형 건축의 짧은 AI 영상을 만드는 워크플로입니다. 용어 사전 페이지가 아닙니다.",
    ],
    [
      "어떤 모델인가요?",
      "Seedance 2.5와 Kling 3.0. 스틸은 Seedream. 둘 다 크레딧이 필요합니다.",
    ],
    [
      "/megastructure와 차이는?",
      "/megastructure는 스틸 우선. 이 슬러그는 제목과 H1로 AI 영상 의도를 고정합니다.",
    ],
    ["로그인이 필요한가요?", "네. 생성은 로그인 후 크레딧을 사용합니다."],
  ],
  relatedTitle: "관련",
  deferredVideo:
    "히어로 영상 데모는 보류. 제목과 H1은 영상 우선. 지금 Seedance 2.5 / Kling 3.0으로 생성하고 아래 스틸을 포스터로 쓰세요.",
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
