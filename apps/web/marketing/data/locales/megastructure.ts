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
  title: "Chinese Megastructure AI Generator – 中式巨构 Stills & Video | Berryon",
  description:
    "Berryon generates Chinese megastructure stills and 5–15s clips — cliff palaces, sky louge, mountain temple cities — with Seedream, then Seedance or Kling. Open the canvas. Sign-in and credits required.",
  h1: "Chinese megastructure stills and short AI video",
  eyebrow: "中式巨构 · image + video · canvas",
  lede: "Berryon generates Chinese megastructure stills and short clips: cliff palaces with flying eaves, sky louge pavilions, mountain temple cities, jade bridges, Silk Road fortresses, and submerged halls. Open the canvas, sign in, and spend credits. Seedream makes the still. Seedance or Kling turns that frame into a 5–15 second flyby.",
  facts: "Stills via Seedream · Video via Seedance / Kling · Sign-in + credits",
  galleryTitle: "What do Chinese megastructure stills look like?",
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
  stillTitle: "How do you generate a Chinese megastructure still?",
  stillBody:
    "Name the building, the flying eaves, the mist, and one human-scale marker. Sign in on the Berryon canvas and run Seedream. That frame is the one you animate next.",
  videoTitle: "How do you make a short Chinese megastructure clip?",
  videoBody:
    "Run Seedance 2.5 or Kling 3.0 on the same account. Use the still as the first frame, or brief a 5–15 second flyby, crane-up, or glide. The clip spends credits separately from the still.",
  creditsNote:
    "Generation needs a Berryon account and enough credits. Credits are reserved on submit and released if a run fails. This page does not invent free unlimited renders.",
  stepsTitle: "What are the steps from still to clip?",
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
  tables: [
    {
      title: "How does a still differ from a short video?",
      headers: ["Compare", "Still", "Short video"],
      rows: [
        ["Output", "One frame you can inspect", "A 5–15 second clip"],
        ["Model on Berryon", "Seedream (or GPT Image)", "Seedance 2.5 or Kling 3.0"],
        ["How you start", "Eaves, mist, and a scale cue", "The still as the first frame"],
      ],
    },
    {
      title: "How is a Chinese megastructure different from generic sci-fi?",
      headers: ["Compare", "中式巨构", "Generic sci-fi"],
      rows: [
        [
          "Buildings",
          "Cliff palaces, sky louge, temple cities",
          "Orbitals, arcologies, chrome towers",
        ],
        ["Materials", "Timber, tile, stone, mist", "Glass, steel, neon"],
        ["Scale cue", "Figures under flying eaves", "Ships and habitat rings"],
      ],
    },
  ],
  faqTitle: "What else should you know before generating?",
  faqs: [
    [
      "Where do these stills come from?",
      "The six images are Seedream 5.0 Pro runs published for Berryon. A new still uses the same canvas path: sign in, then spend credits.",
    ],
    [
      "Which model makes the video?",
      "Seedance 2.5 or Kling 3.0. Start from the still when the clip should keep the eaves, mist, and scale cue.",
    ],
    [
      "What happens to credits if a run fails?",
      "Berryon reserves credits on submit and releases them if the run fails.",
    ],
    [
      "Where are vast-scale trigger stills?",
      "On a separate image page for naves, shafts, and crater rims. This page stays on Chinese megastructure architecture.",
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
    "Berryon 生成中式巨构静帧和 5–15 秒短片：悬崖宫殿、空中楼阁、山水庙城。静帧用 Seedream，短片用 Seedance 或 Kling。打开画布，需登录与积分。",
  h1: "中式巨构静帧与 AI 短视频",
  eyebrow: "中式巨构 · 图片 + 视频 · 画布",
  lede: "Berryon 可以直接生成中式巨构静帧和短片：悬崖宫殿与飞檐、空中楼阁、山水庙城、云中玉桥、丝路要塞、水下宫殿。打开画布并登录，用积分开跑。静帧用 Seedream，再用 Seedance 或 Kling 把同一帧做成 5–15 秒飞掠。",
  facts: "静帧 Seedream · 视频 Seedance / Kling · 登录 + 积分",
  galleryTitle: "中式巨构静帧长什么样？",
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
  stillTitle: "怎样生成一张中式巨构静帧？",
  stillBody:
    "写清建筑、飞檐、雾气和一个人物尺度参照。在 Berryon 画布登录后跑 Seedream。这张静帧就是之后要动画的首帧。",
  videoTitle: "怎样把静帧做成中式巨构短片？",
  videoBody:
    "同一账号跑 Seedance 2.5 或 Kling 3.0。用静帧当首帧，或写成 5–15 秒飞掠、升起、滑行。短片积分与静帧分开扣。",
  creditsNote:
    "生成需要 Berryon 账号和足够积分。提交时预扣，失败会退回。本页不会假装无限免费出片。",
  stepsTitle: "从静帧到短片要哪几步？",
  steps: [
    {
      title: "选定中式巨构镜头",
      body: "悬崖宫殿、空中楼阁、山水庙城、玉桥、丝路要塞或水下宫殿——写清尺度参照和光线。",
    },
    {
      title: "生成静帧",
      body: "打开画布，登录后跑 Seedream。检查飞檐、雾气与人物尺度标记。",
    },
    {
      title: "用 Seedance 或 Kling 动起来",
      body: "把静帧当首帧，或改写成 5–15 秒飞掠。发布前先看运动是否干净。",
    },
  ],
  tables: [
    {
      title: "中式巨构静帧和短视频差在哪？",
      headers: ["对比", "静帧", "短视频"],
      rows: [
        ["成品", "可检查的单帧", "5–15 秒短片"],
        ["Berryon 模型", "Seedream（或 GPT Image）", "Seedance 2.5 或 Kling 3.0"],
        ["怎么起手", "写清飞檐、雾气、尺度参照", "用静帧当首帧"],
      ],
    },
    {
      title: "中式巨构和通用科幻巨构差在哪？",
      headers: ["对比", "中式巨构", "通用科幻巨构"],
      rows: [
        ["建筑", "悬崖宫殿、空中楼阁、山水庙城", "轨道站、方舟城、铬金属塔"],
        ["材料", "木构、瓦、石、雾气", "玻璃、钢、霓虹"],
        ["尺度参照", "飞檐下的人", "飞船与栖居环"],
      ],
    },
  ],
  faqTitle: "生成前还要确认什么？",
  faqs: [
    [
      "这些静帧从哪来？",
      "本页六张图是 Berryon 发布的 Seedream 5.0 Pro 实跑。新图走同一条画布路径：登录后扣积分。",
    ],
    [
      "短片用哪个模型？",
      "Seedance 2.5 或 Kling 3.0。希望飞檐、雾气和尺度参照一致时，用静帧当首帧。",
    ],
    ["失败了积分会怎样？", "提交时预扣，运行失败会退回。"],
    [
      "巨大空间触发图在哪？",
      "在另一张图片页，主题是中殿、深井、陨石坑边缘。本页只做中式巨构建筑。",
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
    "Berryon は崖の宮殿、空中楼閣、山岳寺院都市など中式巨构の静止画と 5–15 秒動画を生成します。静止画は Seedream、動画は Seedance / Kling。キャンバスはサインインとクレジットが必要です。",
  h1: "中華風メガストラクチャー静止画と短いAI動画",
  eyebrow: "中式巨构 · 画像 + 動画 · キャンバス",
  lede: "Berryon は中式巨构の静止画と短い動画を生成します。崖の宮殿と飛檐、空中楼閣、山岳寺院都市、雲の玉橋、シルクロード要塞、水中宮殿。キャンバスでサインインし、クレジットを使います。静止画は Seedream、5–15秒のフライバイは Seedance または Kling です。",
  facts: "静止画 Seedream · 動画 Seedance / Kling · サインイン + クレジット",
  galleryTitle: "中式巨构の静止画はどんな見た目ですか？",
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
  stillTitle: "中式巨构の静止画はどう生成しますか？",
  stillBody:
    "建築、飛檐、霧、人物スケールを書いて Berryon キャンバスで Seedream を実行します。そのフレームが次の動画の先頭になります。",
  videoTitle: "静止画を短い動画にするには？",
  videoBody:
    "同じアカウントで Seedance 2.5 または Kling 3.0 を実行します。静止画を先頭フレームにするか、5–15秒のフライバイ、クレーン、グライドを書きます。",
  creditsNote: "生成にはアカウントと十分なクレジットが必要です。失敗時は予約クレジットが戻ります。",
  stepsTitle: "静止画からクリップまでの手順は？",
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
  tables: [
    {
      title: "中式巨构の静止画と短い動画はどう違いますか？",
      headers: ["比較", "静止画", "短い動画"],
      rows: [
        ["成果物", "確認できる1フレーム", "5–15秒のクリップ"],
        ["Berryonのモデル", "Seedream（または GPT Image）", "Seedance 2.5 または Kling 3.0"],
        ["始め方", "飛檐・霧・スケールを書く", "静止画を先頭フレームにする"],
      ],
    },
    {
      title: "中式巨构と一般的なSF巨大建築はどう違いますか？",
      headers: ["比較", "中式巨构", "一般的なSF"],
      rows: [
        ["建築", "崖の宮殿、空中楼閣、山岳寺院都市", "軌道施設、アークコロジー、クロムの塔"],
        ["材料", "木、瓦、石、霧", "ガラス、鋼、ネオン"],
        ["スケール", "飛檐の下の人物", "船と居住リング"],
      ],
    },
  ],
  faqTitle: "生成前に確認することは？",
  faqs: [
    [
      "静止画はどこから？",
      "この6点は Berryon が公開した Seedream 5.0 Pro の実生成です。新規も同じキャンバスで、サインイン後にクレジットを使います。",
    ],
    [
      "動画はどのモデル？",
      "Seedance 2.5 または Kling 3.0。飛檐・霧・スケールを揃えるなら静止画を先頭フレームにします。",
    ],
    ["失敗したらクレジットは？", "送信時に予約し、失敗すると戻ります。"],
    [
      "広大スケールの静止画はどこ？",
      "身廊・立坑・クレーター縁は別の画像ページです。このページは中式巨构の建築だけを扱います。",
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
    "Berryon에서 절벽 궁전, 공중누각, 산악 사원 도시 등 중식거구 스틸과 5–15초 영상을 생성합니다. 스틸은 Seedream, 영상은 Seedance / Kling. 캔버스는 로그인과 크레딧이 필요합니다.",
  h1: "중국풍 메가스트럭처 스틸과 짧은 AI 영상",
  eyebrow: "중식거구 · 이미지 + 영상 · 캔버스",
  lede: "Berryon은 중식거구 스틸과 짧은 영상을 만듭니다. 절벽 궁전과 비첨, 공중누각, 산악 사원 도시, 구름 옥교, 실크로드 요새, 수중 궁전. 캔버스에 로그인해 크레딧을 사용하세요. 스틸은 Seedream, 5–15초 플라이바이는 Seedance 또는 Kling입니다.",
  facts: "스틸 Seedream · 영상 Seedance / Kling · 로그인 + 크레딧",
  galleryTitle: "중식거구 스틸은 어떻게 보이나요?",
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
  stillTitle: "중식거구 스틸은 어떻게 생성하나요?",
  stillBody:
    "건물, 비첨, 안개, 사람 스케일을 적고 Berryon 캔버스에서 Seedream을 실행하세요. 그 프레임이 다음 영상의 첫 프레임입니다.",
  videoTitle: "스틸을 짧은 영상으로 만들려면?",
  videoBody:
    "같은 계정에서 Seedance 2.5 또는 Kling 3.0을 실행하세요. 스틸을 첫 프레임으로 쓰거나 5–15초 플라이바이, 크레인업, 활공을 적습니다.",
  creditsNote: "생성에는 계정과 충분한 크레딧이 필요합니다. 실패 시 예약 크레딧이 반환됩니다.",
  stepsTitle: "스틸에서 클립까지 단계는?",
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
  tables: [
    {
      title: "중식거구 스틸과 짧은 영상은 어떻게 다른가요?",
      headers: ["비교", "스틸", "짧은 영상"],
      rows: [
        ["결과물", "확인할 수 있는 한 프레임", "5–15초 클립"],
        ["Berryon 모델", "Seedream(또는 GPT Image)", "Seedance 2.5 또는 Kling 3.0"],
        ["시작", "비첨·안개·스케일을 적기", "스틸을 첫 프레임으로"],
      ],
    },
    {
      title: "중식거구와 일반 SF 거대 건축은 어떻게 다른가요?",
      headers: ["비교", "중식거구", "일반 SF"],
      rows: [
        ["건축", "절벽 궁전, 공중누각, 산악 사원 도시", "궤도 시설, 아콜로지, 크롬 타워"],
        ["재료", "목재, 기와, 돌, 안개", "유리, 강철, 네온"],
        ["스케일", "비첨 아래 사람", "함선과 거주 링"],
      ],
    },
  ],
  faqTitle: "생성 전에 무엇을 확인하나요?",
  faqs: [
    [
      "스틸은 어디서 왔나요?",
      "여섯 장은 Berryon이 공개한 Seedream 5.0 Pro 실생성입니다. 새 스틸도 같은 캔버스에서 로그인 후 크레딧을 사용합니다.",
    ],
    [
      "영상은 어떤 모델인가요?",
      "Seedance 2.5 또는 Kling 3.0. 비첨·안개·스케일을 맞추려면 스틸을 첫 프레임으로 쓰세요.",
    ],
    ["실패하면 크레딧은?", "제출 때 예약하고, 실패하면 돌아옵니다."],
    [
      "광대한 스케일 스틸은 어디에 있나요?",
      "신랑·갱도·운석 구덩이 가장자리는 별도 이미지 페이지입니다. 이 페이지는 중식거구 건축만 다룹니다.",
    ],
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
