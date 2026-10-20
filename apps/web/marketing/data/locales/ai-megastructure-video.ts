import type { MarketingLocale } from "../../lib/i18n";

type ComparisonTable = {
  title: string;
  headers: [string, string, string];
  rows: Array<[string, string, string]>;
};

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
  tables: ComparisonTable[];
  faqTitle: string;
  faqs: Array<[string, string]>;
  relatedTitle: string;
  related: Array<[string, string]>;
  deferredVideo: string;
};

const en: Copy = {
  title: "AI Chinese Megastructure Video – Fly Through 中式巨构 | Berryon",
  description:
    "Berryon makes 5–15s AI video of Chinese megastructures — cliff-palace flybys, temple-city crane-ups, jade-bridge glides — on Seedance or Kling. Canvas sign-in and credits required.",
  h1: "AI Chinese megastructure video: fly through 中式巨构",
  eyebrow: "AI video · 中式巨构 fly-through · canvas",
  lede: "Berryon makes short AI video of Chinese megastructures: flybys over cliff palaces, crane-ups through mountain temple cities, and glides across jade bridges. Sign in on the canvas and spend credits on Seedance 2.5 or Kling 3.0, using a Seedream still as the first frame.",
  facts: "Video via Seedance / Kling · Stills via Seedream · Sign-in + credits",
  galleryTitle: "Which frames can open a Chinese megastructure video?",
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
  videoTitle: "Which models render the fly-through?",
  videoBody:
    "Seedance 2.5 and Kling 3.0 run on the Berryon canvas. Sign in and spend credits. Name one camera move and keep the clip to 5–15 seconds.",
  stillTitle: "Where do you get the poster still?",
  stillBody:
    "Use the six Seedream frames on /megastructure, or generate a matching frame on the canvas before you animate.",
  creditsNote:
    "Generation needs a Berryon account and enough credits. Credits are reserved on submit and released if a run fails. This page does not invent free unlimited renders.",
  stepsTitle: "How do you ship a 5–15 second clip?",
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
  tables: [
    {
      title: "Should you start with a still or a video?",
      headers: ["Compare", "Still", "Video"],
      rows: [
        ["You need", "A poster or first frame", "A flyby, crane-up, or glide"],
        ["Model", "Seedream on /megastructure", "Seedance 2.5 or Kling 3.0"],
        ["Length", "One frame", "5–15 seconds"],
      ],
    },
    {
      title: "How does a 中式巨构 fly-through differ from generic sci-fi?",
      headers: ["Compare", "中式巨构 clip", "Generic sci-fi"],
      rows: [
        ["Subject", "Eaves, pavilions, jade bridges", "Orbitals and neon arcologies"],
        ["Camera", "Courtyard crane, bridge approach, mist glide", "Ship pass or habitat ring"],
        ["Poster frames", "The six stills on /megastructure", "A different image set"],
      ],
    },
  ],
  faqTitle: "What else should you check?",
  faqs: [
    [
      "How do I generate the video?",
      "Open the Berryon canvas, sign in, and run Seedance 2.5 or Kling 3.0. Credits reserve on submit.",
    ],
    [
      "How is this page different from the stills page?",
      "/megastructure leads with the still. This page leads with the camera move, the duration, and the video model.",
    ],
    ["How long should the clip be?", "5–15 seconds, with one move: flyby, crane-up, or glide."],
    ["What if the run fails?", "Berryon releases the reserved credits."],
  ],
  relatedTitle: "Related",
  related: [
    ["Megastructure stills", "/megastructure"],
    ["Seedance 2.5 video", "/seedance-2-5"],
    ["Kling 3.0", "/kling-3-0"],
    ["Seedream 5 Pro", "/seedream-5-pro"],
    ["AI film shots", "/ai-film-generator"],
  ],
  deferredVideo:
    "Hero video demos for this slug are deferred — title and H1 stay video-first. Generate clips now on Seedance 2.5 or Kling 3.0; stills below are poster frames.",
};

const zh: Copy = {
  title: "中式巨构 AI 视频生成 – 飞掠飞檐楼阁与山水庙城 | Berryon",
  description:
    "Berryon 生成 5–15 秒中式巨构 AI 视频：悬崖宫殿飞掠、山水庙城升起、云中玉桥滑行。画布上跑 Seedance 或 Kling，需登录与积分。",
  h1: "中式巨构 AI 视频：飞掠飞檐楼阁与山水庙城",
  eyebrow: "AI 视频 · 中式巨构飞掠 · 画布",
  lede: "Berryon 用来做中式巨构短视频：悬崖宫殿飞掠、山水庙城升起、云中玉桥滑行。打开画布并登录，用积分跑 Seedance 2.5 或 Kling 3.0。需要画面一致时，用 Seedream 静帧当首帧。",
  facts: "视频 Seedance / Kling · 静帧 Seedream · 登录 + 积分",
  galleryTitle: "哪些静帧可以开一条中式巨构视频？",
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
  videoTitle: "飞掠视频用哪些模型？",
  videoBody:
    "Berryon 画布上跑 Seedance 2.5 与 Kling 3.0。登录后扣积分。只写一个机位，时长控制在 5–15 秒。",
  stillTitle: "封面静帧去哪取？",
  stillBody: "用 /megastructure 上的六张 Seedream 中式巨构静帧，或在画布先生成匹配帧再动画。",
  creditsNote:
    "生成需要 Berryon 账号和足够积分。提交时预扣，失败会退回。本页不会假装无限免费出片。",
  stepsTitle: "怎样交出一条 5–15 秒短片？",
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
  tables: [
    {
      title: "先做静帧还是先做视频？",
      headers: ["对比", "静帧", "视频"],
      rows: [
        ["你要的", "封面或首帧", "飞掠、升起或滑行"],
        ["模型", "/megastructure 上的 Seedream", "Seedance 2.5 或 Kling 3.0"],
        ["长度", "单帧", "5–15 秒"],
      ],
    },
    {
      title: "中式巨构飞掠和通用科幻飞掠差在哪？",
      headers: ["对比", "中式巨构短片", "通用科幻"],
      rows: [
        ["主体", "飞檐、楼阁、玉桥", "轨道站与霓虹方舟城"],
        ["机位", "庭院升起、桥面接近、雾中滑行", "飞船掠过或栖居环"],
        ["封面帧", "/megastructure 的六张静帧", "另一套画面"],
      ],
    },
  ],
  faqTitle: "生成前还要核对什么？",
  faqs: [
    ["视频怎么生成？", "打开 Berryon 画布，登录后跑 Seedance 2.5 或 Kling 3.0。提交时预扣积分。"],
    ["和静帧页有何不同？", "/megastructure 以静帧开头。本页以机位、时长和视频模型开头。"],
    ["短片做多长？", "5–15 秒，只保留一个运动：飞掠、升起或滑行。"],
    ["运行失败会怎样？", "Berryon 会退回预扣的积分。"],
  ],
  relatedTitle: "相关",
  related: [
    ["巨构静帧", "/megastructure"],
    ["Seedance 2.5 视频", "/seedance-2-5"],
    ["Kling 3.0", "/kling-3-0"],
    ["Seedream 5 Pro", "/seedream-5-pro"],
    ["电影感镜头", "/ai-film-generator"],
  ],
  deferredVideo:
    "本 slug 的英雄视频样片暂缓——标题与 H1 仍以视频为先。现在可用 Seedance 2.5 或 Kling 3.0 生成；下方静帧可作封面。",
};

const ja: Copy = {
  ...en,
  title: "中華風メガストラクチャー AI動画 – 中式巨构フライスルー | Berryon",
  description:
    "Berryon で中式巨构の 5–15 秒 AI 動画を生成。崖の宮殿のフライバイ、山岳寺院のクレーン、玉橋の滑走。Seedance / Kling。サインインとクレジットが必要です。",
  h1: "中華風メガストラクチャーAI動画：中式巨构を飛び抜ける",
  eyebrow: "AI動画 · 中式巨构フライスルー · キャンバス",
  lede: "Berryon は中式巨构の短い AI 動画を作ります。崖の宮殿のフライバイ、山岳寺院都市のクレーンアップ、玉橋の滑走。キャンバスでサインインし、Seedance 2.5 または Kling 3.0 にクレジットを使います。絵を揃えるなら Seedream の静止画を先頭フレームに。",
  facts: "動画 Seedance / Kling · 静止画 Seedream · サインイン + クレジット",
  galleryTitle: "どのフレームから中式巨构の動画を始めますか？",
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
  videoTitle: "フライスルーはどのモデルですか？",
  videoBody:
    "Berryon キャンバスで Seedance 2.5 と Kling 3.0 を実行します。サインインしてクレジットを使い、動きは一つ、長さは 5–15 秒。",
  stillTitle: "ポスター静止画はどこで取りますか？",
  stillBody: "/megastructure の6点を使うか、動画化する前にキャンバスで合うフレームを生成します。",
  creditsNote: "生成にはアカウントと十分なクレジットが必要です。失敗時は予約クレジットが戻ります。",
  stepsTitle: "5–15秒のクリップはどう出しますか？",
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
  tables: [
    {
      title: "静止画と動画、どちらから始めますか？",
      headers: ["比較", "静止画", "動画"],
      rows: [
        ["必要なもの", "ポスターまたは先頭フレーム", "フライバイ、クレーン、グライド"],
        ["モデル", "/megastructure の Seedream", "Seedance 2.5 または Kling 3.0"],
        ["長さ", "1フレーム", "5–15秒"],
      ],
    },
    {
      title: "中式巨构のフライスルーと一般的なSFはどう違いますか？",
      headers: ["比較", "中式巨构の短尺", "一般的なSF"],
      rows: [
        ["被写体", "飛檐、楼閣、玉橋", "軌道施設とネオンのアークコロジー"],
        ["カメラ", "中庭クレーン、橋への接近、霧の滑走", "船の通過または居住リング"],
        ["ポスター", "/megastructure の6点", "別の画像セット"],
      ],
    },
  ],
  faqTitle: "ほかに確認することは？",
  faqs: [
    [
      "動画はどう生成しますか？",
      "Berryon キャンバスを開き、サインインして Seedance 2.5 または Kling 3.0 を実行します。送信時にクレジットを予約します。",
    ],
    [
      "静止画ページとの違いは？",
      "/megastructure は静止画から始まります。このページはカメラワーク、長さ、動画モデルから始まります。",
    ],
    ["長さは？", "5–15秒。動きはフライバイ、クレーン、グライドのいずれか一つ。"],
    ["失敗したら？", "予約したクレジットは戻ります。"],
  ],
  relatedTitle: "関連",
  deferredVideo:
    "ヒーロー動画デモは後回し。タイトルとH1は動画先行のまま。いま Seedance 2.5 / Kling 3.0 で生成し、下の静止画をポスターに。",
};

const ko: Copy = {
  ...en,
  title: "중국풍 메가스트럭처 AI 영상 – 중식거구 플라이스루 | Berryon",
  description:
    "Berryon에서 중식거구 5–15초 AI 영상을 생성합니다. 절벽 궁전 플라이바이, 사원 도시 크레인업, 옥교 활공. Seedance / Kling. 로그인과 크레딧이 필요합니다.",
  h1: "중국풍 메가스트럭처 AI 영상: 중식거구를 날아다니기",
  eyebrow: "AI 영상 · 중식거구 플라이스루 · 캔버스",
  lede: "Berryon은 중식거구 짧은 AI 영상을 만듭니다. 절벽 궁전 플라이바이, 산악 사원 도시 크레인업, 옥교 활공. 캔버스에 로그인해 Seedance 2.5 또는 Kling 3.0에 크레딧을 쓰세요. 화면을 맞추려면 Seedream 스틸을 첫 프레임으로 씁니다.",
  facts: "영상 Seedance / Kling · 스틸 Seedream · 로그인 + 크레딧",
  galleryTitle: "어떤 프레임으로 중식거구 영상을 시작하나요?",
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
  videoTitle: "플라이스루는 어떤 모델인가요?",
  videoBody:
    "Berryon 캔버스에서 Seedance 2.5와 Kling 3.0을 실행합니다. 로그인 후 크레딧을 쓰고, 움직임은 하나, 길이는 5–15초로 둡니다.",
  stillTitle: "포스터 스틸은 어디서 가져오나요?",
  stillBody: "/megastructure의 6장을 쓰거나, 움직이기 전에 캔버스에서 맞는 프레임을 생성합니다.",
  creditsNote: "생성에는 계정과 충분한 크레딧이 필요합니다. 실패 시 예약 크레딧이 반환됩니다.",
  stepsTitle: "5–15초 클립은 어떻게 내나요?",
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
  tables: [
    {
      title: "스틸과 영상, 무엇부터 시작하나요?",
      headers: ["비교", "스틸", "영상"],
      rows: [
        ["필요한 것", "포스터 또는 첫 프레임", "플라이바이, 크레인업, 활공"],
        ["모델", "/megastructure의 Seedream", "Seedance 2.5 또는 Kling 3.0"],
        ["길이", "한 프레임", "5–15초"],
      ],
    },
    {
      title: "중식거구 플라이스루와 일반 SF는 어떻게 다른가요?",
      headers: ["비교", "중식거구 클립", "일반 SF"],
      rows: [
        ["주제", "비첨, 누각, 옥교", "궤도 시설과 네온 아콜로지"],
        ["카메라", "마당 크레인, 다리 접근, 안개 활공", "함선 통과 또는 거주 링"],
        ["포스터", "/megastructure의 6장", "다른 이미지 세트"],
      ],
    },
  ],
  faqTitle: "그 밖에 무엇을 확인하나요?",
  faqs: [
    [
      "영상은 어떻게 생성하나요?",
      "Berryon 캔버스를 열고 로그인한 뒤 Seedance 2.5 또는 Kling 3.0을 실행합니다. 제출 때 크레딧이 예약됩니다.",
    ],
    [
      "스틸 페이지와 차이는?",
      "/megastructure는 스틸로 시작합니다. 이 페이지는 카메라 움직임, 길이, 영상 모델로 시작합니다.",
    ],
    ["길이는?", "5–15초. 움직임은 플라이바이, 크레인업, 활공 중 하나."],
    ["실패하면?", "예약한 크레딧이 돌아옵니다."],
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
