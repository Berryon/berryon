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
  stillTitle: string;
  stillBody: string;
  triggerTitle: string;
  triggerBody: string;
  creditsNote: string;
  stepsTitle: string;
  steps: Array<{ title: string; body: string }>;
  tables: ComparisonTable[];
  faqTitle: string;
  faqs: Array<[string, string]>;
  relatedTitle: string;
  related: Array<[string, string]>;
};

const en: Copy = {
  title: "Megalophobia Pictures – Generate Vast-Scale Trigger Stills | Berryon",
  description:
    "Berryon generates megalophobia pictures: endless naves, crater-rim cities, deep shafts, monolith fields. Seedream stills on the canvas. Sign-in and credits required.",
  h1: "Generate megalophobia pictures: vast-scale trigger stills",
  eyebrow: "Image · vast-scale stills · canvas",
  lede: "Berryon generates megalophobia pictures as stills you can use right away: an endless nave, a crater-rim megacity, an orbital interior, a desert monolith field, a mine shaft looking up, or a submerged amphitheater. Sign in on the canvas, spend credits, and run Seedream for the trigger image.",
  facts: "Stills via Seedream · Sign-in + credits · Visual gallery first",
  galleryTitle: "Which stills read as megalophobia pictures?",
  galleryNote:
    "Real Seedream 5.0 Pro runs for this lander — compositions tuned for vast-scale awe, distinct from the /megastructure set.",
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
  stillTitle: "How do you generate a vast-scale trigger still?",
  stillBody:
    "Name the space, the vanishing point, the haze, and a tiny human marker. Sign in on the Berryon canvas and run Seedream.",
  triggerTitle: "What should the prompt specify?",
  triggerBody:
    "Specify the room or landscape and the scale cue: endless nave, crater rim, shaft looking up, monolith field. The still is the image you drop into a moodboard.",
  creditsNote:
    "Generation needs a Berryon account and enough credits. Credits are reserved on submit and released if a run fails. This page does not invent free unlimited renders.",
  stepsTitle: "What are the steps to a trigger still?",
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
  tables: [
    {
      title: "Do you want a trigger image or an encyclopedia page?",
      headers: ["Compare", "Trigger image", "Encyclopedia page"],
      rows: [
        ["You leave with", "A still", "A written entry"],
        ["Subject", "Nave, shaft, rim, monolith field", "Terms and background"],
        ["Next step", "Canvas and Seedream", "Another article"],
      ],
    },
    {
      title: "How do these stills differ from Chinese megastructure stills?",
      headers: ["Compare", "Trigger stills", "中式巨构 stills"],
      rows: [
        ["Aim", "Scale is the subject", "Chinese architecture at impossible scale"],
        ["Look", "Naves, shafts, crater rims, monoliths", "Flying eaves, sky louge, temple cities"],
        ["Next", "Optional Seedance or Kling clip", "/megastructure, then video"],
      ],
    },
  ],
  faqTitle: "What else do people ask about these pictures?",
  faqs: [
    [
      "Where do I generate megalophobia pictures?",
      "On the Berryon canvas. Sign in, spend credits, and run Seedream. The gallery is published Seedream 5.0 Pro output.",
    ],
    [
      "What makes the scale read?",
      "A vanishing point, haze, and a tiny human-scale marker inside a space that dwarfs them.",
    ],
    [
      "Can I animate the still later?",
      "Yes. Seedance or Kling can move the same scene. Chinese megastructure clips are on /ai-megastructure-video.",
    ],
    [
      "Do I need an account?",
      "Yes. Proofs are visible here. A new still reserves credits and releases them if the run fails.",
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
    "Berryon 生成巨物恐惧症图片：无尽中殿、陨石坑巨城边缘、深矿井、巨碑田。画布上用 Seedream 出静帧。需登录与积分。",
  h1: "生成巨物恐惧症图片：巨大空间触发静图",
  eyebrow: "图片 · 巨大空间静图 · 画布",
  lede: "Berryon 用来直接生成巨物恐惧症图片：无尽中殿、陨石坑巨城、轨道栖息地内部、沙漠巨碑田、深矿井仰视、水下圆形剧场。打开画布，登录后用积分跑 Seedream，拿到可当触发图的静帧。",
  facts: "静帧 Seedream · 登录 + 积分 · 先看图库",
  galleryTitle: "哪些静图会读成巨物触发图？",
  galleryNote: "本页为 Seedream 5.0 Pro 实跑样张，构图侧重巨大尺度，与 /megastructure 套图不同。",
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
  stillTitle: "怎样生成一张巨大空间触发静图？",
  stillBody: "写清空间、消失点、雾气和一个微小人物标记。在 Berryon 画布登录后跑 Seedream。",
  triggerTitle: "提示词要写清什么？",
  triggerBody:
    "写清空间和尺度参照：无尽中殿、陨石坑边缘、仰视深井、巨碑田。成品是可以放进情绪板的静帧。",
  creditsNote:
    "生成需要 Berryon 账号和足够积分。提交时预扣，失败会退回。本页不会假装无限免费出片。",
  stepsTitle: "做一张触发静图要哪几步？",
  steps: [
    {
      title: "选定巨大感线索",
      body: "无尽大厅、陨石坑边缘、深井、巨碑田——让尺度本身成为主体。",
    },
    {
      title: "生成静帧",
      body: "打开画布，登录后跑 Seedream。检查消失线、雾气与微小人物参照。",
    },
    {
      title: "复用或做成短视频",
      body: "留给情绪板，或把同一场景推进 Seedance / Kling 短片。",
    },
  ],
  tables: [
    {
      title: "要触发图，还是百科词条？",
      headers: ["对比", "触发图", "百科词条"],
      rows: [
        ["带走的是", "一张静帧", "一段文字条目"],
        ["主体", "中殿、深井、坑缘、巨碑田", "术语和背景"],
        ["下一步", "画布和 Seedream", "另一篇文章"],
      ],
    },
    {
      title: "这些静图和中式巨构静帧差在哪？",
      headers: ["对比", "触发静图", "中式巨构静帧"],
      rows: [
        ["目的", "尺度本身是主体", "不可能尺度的中式建筑"],
        ["画面", "中殿、深井、坑缘、巨碑", "飞檐、空中楼阁、山水庙城"],
        ["接着", "可选 Seedance 或 Kling 短片", "/megastructure，再做视频"],
      ],
    },
  ],
  faqTitle: "这些图还会被问到什么？",
  faqs: [
    [
      "巨物恐惧症图片在哪生成？",
      "在 Berryon 画布。登录、扣积分、跑 Seedream。上方图库是已发布的 Seedream 5.0 Pro 样张。",
    ],
    ["尺度怎样才读得出来？", "消失点、雾气，以及被空间压得很小的人物标记。"],
    [
      "静帧之后能做成视频吗？",
      "可以。Seedance 或 Kling 能推动同一场景。中式巨构短片在 /ai-megastructure-video。",
    ],
    ["需要账号吗？", "需要。本页展示样张。新静帧提交时预扣积分，失败会退回。"],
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
    "Berryon で巨物恐怖症の画像を生成：終わりのない身廊、クレーター縁、深い立坑、モノリス群。キャンバスで Seedream。サインインとクレジットが必要です。",
  h1: "巨物恐怖症の画像を生成：広大スケールの静止画",
  eyebrow: "画像 · 広大スケール静止画 · キャンバス",
  lede: "Berryon はすぐ使える巨物恐怖症の画像を生成します。無限の身廊、クレーター縁の都市、軌道居住区、砂漠のモノリス、立坑の見上げ、水中円形劇場。キャンバスでサインインし、クレジットを使って Seedream でトリガー画像を出します。",
  facts: "静止画 Seedream · サインイン + クレジット · ギャラリー先行",
  galleryTitle: "どの静止画が巨物のトリガー画像になりますか？",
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
  stillTitle: "広大スケールのトリガー静止画はどう生成しますか？",
  stillBody:
    "空間、消失点、霞、小さな人物マーカーを書きます。Berryon キャンバスでサインインし Seedream を実行します。",
  triggerTitle: "プロンプトには何を書きますか？",
  triggerBody:
    "空間とスケールの手がかり：無限の身廊、クレーター縁、立坑の見上げ、モノリス群。成果物はムードボードに置ける静止画です。",
  creditsNote: "生成にはアカウントと十分なクレジットが必要です。失敗時は予約クレジットが戻ります。",
  stepsTitle: "トリガー静止画までの手順は？",
  steps: [
    { title: "広大さの手がかりを決める", body: "無限のホール、クレーター縁、立坑、モノリス群。" },
    { title: "静止画を生成", body: "キャンバスでサインインし Seedream を実行。" },
    { title: "再利用または動画化", body: "ムードボード用に残すか Seedance / Kling へ。" },
  ],
  tables: [
    {
      title: "トリガー画像と百科事典、どちらが欲しいですか？",
      headers: ["比較", "トリガー画像", "百科事典"],
      rows: [
        ["持ち帰るもの", "静止画", "文章の項目"],
        ["主題", "身廊、立坑、縁、モノリス群", "用語と背景"],
        ["次", "キャンバスと Seedream", "別の記事"],
      ],
    },
    {
      title: "これらの静止画と中式巨构の静止画はどう違いますか？",
      headers: ["比較", "トリガー静止画", "中式巨构の静止画"],
      rows: [
        ["狙い", "スケールそのものが主題", "不可能なスケールの中華建築"],
        ["見た目", "身廊、立坑、クレーター縁、モノリス", "飛檐、空中楼閣、山岳寺院都市"],
        ["次", "任意で Seedance / Kling", "/megastructure から動画へ"],
      ],
    },
  ],
  faqTitle: "この画像についてほかに何を聞かれますか？",
  faqs: [
    [
      "巨物恐怖症の画像はどこで生成しますか？",
      "Berryon キャンバスです。サインインし、クレジットを使い、Seedream を実行します。ギャラリーは公開済みの Seedream 5.0 Pro です。",
    ],
    ["スケールはどう読めますか？", "消失点、霞、空間に対して小さい人物マーカー。"],
    [
      "あとから動画にできますか？",
      "できます。Seedance または Kling で同じ場面を動かします。中式巨构の短尺は /ai-megastructure-video。",
    ],
    [
      "アカウントは必要？",
      "必要です。ここにあるのは証明画像です。新しい静止画は送信時にクレジットを予約し、失敗すると戻します。",
    ],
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
    "Berryon에서 거대공포증 이미지를 생성합니다. 끝없는 신랑, 운석 구덩이 가장자리, 깊은 갱도, 모노리스 밭. 캔버스의 Seedream 스틸. 로그인과 크레딧이 필요합니다.",
  h1: "거대공포증 이미지 생성: 광대한 스케일 스틸",
  eyebrow: "이미지 · 광대 스케일 스틸 · 캔버스",
  lede: "Berryon은 바로 쓸 수 있는 거대공포증 이미지를 생성합니다. 끝없는 신랑, 운석 구덩이 메가시티, 궤도 서식지, 사막 모노리스 밭, 갱도를 올려다본 장면, 수중 원형 극장. 캔버스에 로그인해 크레딧으로 Seedream 트리거 스틸을 만드세요.",
  facts: "스틸 Seedream · 로그인 + 크레딧 · 갤러리 우선",
  galleryTitle: "어떤 스틸이 거대 트리거 이미지로 읽히나요?",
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
  stillTitle: "광대한 스케일 트리거 스틸은 어떻게 생성하나요?",
  stillBody:
    "공간, 소실점, 안개, 작은 사람 표시를 적으세요. Berryon 캔버스에 로그인해 Seedream을 실행합니다.",
  triggerTitle: "프롬프트에는 무엇을 적나요?",
  triggerBody:
    "공간과 스케일 단서: 끝없는 신랑, 운석 구덩이 가장자리, 올려다본 갱도, 모노리스 밭. 결과물은 무드보드에 넣는 스틸입니다.",
  creditsNote: "생성에는 계정과 충분한 크레딧이 필요합니다. 실패 시 예약 크레딧이 반환됩니다.",
  stepsTitle: "트리거 스틸까지 단계는?",
  steps: [
    {
      title: "광대함의 단서를 고른다",
      body: "끝없는 홀, 운석 구덩이 가장자리, 갱도, 모노리스 밭.",
    },
    { title: "스틸 생성", body: "캔버스에 로그인해 Seedream을 실행합니다." },
    { title: "재사용 또는 영상화", body: "무드보드로 두거나 Seedance / Kling으로 옮깁니다." },
  ],
  tables: [
    {
      title: "트리거 이미지와 백과 항목, 무엇이 필요한가요?",
      headers: ["비교", "트리거 이미지", "백과 항목"],
      rows: [
        ["가져가는 것", "스틸", "글 항목"],
        ["주제", "신랑, 갱도, 가장자리, 모노리스 밭", "용어와 배경"],
        ["다음", "캔버스와 Seedream", "다른 글"],
      ],
    },
    {
      title: "이 스틸과 중식거구 스틸은 어떻게 다른가요?",
      headers: ["비교", "트리거 스틸", "중식거구 스틸"],
      rows: [
        ["목적", "스케일 자체가 주제", "불가능한 스케일의 중국 건축"],
        ["화면", "신랑, 갱도, 구덩이 가장자리, 모노리스", "비첨, 공중누각, 산악 사원 도시"],
        ["다음", "선택적 Seedance / Kling", "/megastructure 다음 영상"],
      ],
    },
  ],
  faqTitle: "이 이미지에 대해 또 무엇을 묻나요?",
  faqs: [
    [
      "거대공포증 이미지는 어디서 생성하나요?",
      "Berryon 캔버스입니다. 로그인하고 크레딧을 쓴 뒤 Seedream을 실행합니다. 갤러리는 공개된 Seedream 5.0 Pro 결과입니다.",
    ],
    ["스케일은 어떻게 읽히나요?", "소실점, 안개, 공간에 비해 작은 사람 표시."],
    [
      "나중에 영상으로 만들 수 있나요?",
      "가능합니다. Seedance 또는 Kling으로 같은 장면을 움직입니다. 중식거구 클립은 /ai-megastructure-video.",
    ],
    [
      "계정이 필요한가요?",
      "필요합니다. 여기 있는 것은 증명 스틸입니다. 새 스틸은 제출 때 크레딧을 예약하고 실패하면 돌려줍니다.",
    ],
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
