import type { MarketingLocale } from "../../lib/i18n";

export const motionGraphicsPageLocales = ["en", "zh-CN", "ja", "ko"] as const;

export type MotionGraphicsCopy = {
  title: string;
  description: string;
  h1: string;
  eyebrow: string;
  lede: string;
  primaryCta: string;
  secondaryCta: string;
  canvasCta: string;
  plansCta: string;
  word: string;
  demos: readonly { kicker: string; title: string; caption: string }[];
  stepsTitle: string;
  steps: readonly { title: string; body: string }[];
  limitsTitle: string;
  limits: readonly string[];
  boundary: string;
  faqTitle: string;
  faqs: readonly (readonly [string, string])[];
  relatedTitle: string;
  related: readonly (readonly [string, string])[];
};

const related = [
  ["Seedance 2.5", "/seedance-2-5"],
  ["Kling 3.0", "/kling-3-0"],
  ["Seedance 2.0", "/seedance-2-0"],
  ["AI video generator", "/ai-video-generator"],
] as const;

const en: MotionGraphicsCopy = {
  title: "Kinetic Type, Explainer Charts & Logo Motion | Berryon",
  description:
    "Brief kinetic titles, explainer charts, and logo motion. Berryon returns a short video from Seedance 2.5 or Kling 3.0, not a vector timeline or an HTML render.",
  h1: "AI motion graphics for kinetic type, charts, and logos",
  eyebrow: "AI motion graphics generator",
  lede: "A kinetic title, a chart that builds, or a logo that settles. The result is a short video clip.",
  primaryCta: "Generate a clip in Seedance 2.5",
  secondaryCta: "Open Kling 3.0",
  canvasCta: "Open the canvas",
  plansCta: "See subscription plans",
  word: "MOVE",
  demos: [
    {
      kicker: "Kinetic type",
      title: "A title that arrives on a beat",
      caption:
        "Page illustration of the brief. Seedance 2.5 or Kling 3.0 turns the description into a video, not typeset frames.",
    },
    {
      kicker: "Explainer chart",
      title: "Bars and a line that make a point",
      caption:
        "Page illustration. The clip is generated video, so chart labels and numbers can drift. Check them before you publish.",
    },
    {
      kicker: "Logo motion",
      title: "A mark that scales and settles",
      caption:
        "Page illustration. To start from your own logo still, open the canvas and use Kling 3.0 or Seedance 2.0.",
    },
  ],
  stepsTitle: "Brief the motion, then generate the clip",
  steps: [
    {
      title: "Name the graphic motion",
      body: "Kinetic title, chart build, or logo move. Say what enters, what holds, and how it exits.",
    },
    {
      title: "Generate a short clip",
      body: "Seedance 2.5 takes the text brief. Kling 3.0 is the other text-to-video path. Open the canvas when the clip must start from a still.",
    },
    {
      title: "Watch the frames",
      body: "Letterforms, chart labels, and logos can drift. This is a video model, not a locked vector render.",
    },
  ],
  limitsTitle: "What this page actually generates",
  limits: [
    "Seedance 2.5 is text-to-video, 4–30 seconds, at 480p, 720p, or 1080p. It does not take a reference image.",
    "Kling 3.0 Pro is text-to-video, 3–15 seconds, in 16:9, 9:16, or 1:1. Reference images belong on the canvas.",
    "No music ships with this page. Bring your own licensed audio.",
  ],
  boundary:
    "Berryon does not render Remotion, HyperFrames, SVG timelines, or HTML into video, and it is not Claude Motion.",
  faqTitle: "AI motion graphics, kinetic type, and logo motion",
  faqs: [
    [
      "What is an AI motion graphics generator?",
      "A way to brief short graphic motion: kinetic type, explainer charts, and logo moves. Berryon generates a video clip with Seedance 2.5 or Kling 3.0. It does not return an After Effects project, a Lottie file, or an editable timeline.",
    ],
    [
      "Can it make kinetic typography?",
      "Yes, as a video clip. Describe the line, the entrance, and the timing. Seedance 2.5 accepts text only, from 4 to 30 seconds. Letterforms in a generated video can warp. This is not typeset animation.",
    ],
    [
      "Can it make an explainer chart?",
      "Describe the chart, the order the bars or line appear, and the point they make. You get a short video, not a data-bound chart you can edit. Check every number in the clip before you publish.",
    ],
    [
      "Can it animate a logo?",
      "Describe the move, or place your logo still on the canvas and generate with Kling 3.0 or Seedance 2.0. Those models accept reference images. Seedance 2.5 does not.",
    ],
    [
      "Does this turn HTML into video?",
      "No. Berryon does not render HTML, SVG timelines, or page captures into a video. The clip comes from a video model.",
    ],
    [
      "Is this Claude Motion?",
      "No. Berryon is not an Anthropic partner and does not ship Claude Motion. This page does not render Remotion.",
    ],
  ],
  relatedTitle: "Generate the clip",
  related,
};

const zh: MotionGraphicsCopy = {
  title: "动态文字、讲解图表与标志动效 | Berryon",
  description:
    "写下动态文字、讲解图表或标志动效。Berryon 用 Seedance 2.5 或 Kling 3.0 生成短视频，不是矢量时间轴，也不把 HTML 渲成视频。",
  h1: "AI 动态图形：动态文字、讲解图表与标志动效",
  eyebrow: "AI 动态图形生成器",
  lede: "一句入场的标题、一组长出来的图表，或一枚落定的标志。得到的是一段短视频。",
  primaryCta: "用 Seedance 2.5 生成短片",
  secondaryCta: "打开 Kling 3.0",
  canvasCta: "打开画布",
  plansCta: "查看订阅方案",
  word: "开场",
  demos: [
    {
      kicker: "动态文字",
      title: "按节拍入场的标题",
      caption: "这是页面示意图。Seedance 2.5 或 Kling 3.0 会把描述做成视频，不是逐帧排好的文字。",
    },
    {
      kicker: "讲解图表",
      title: "柱形和折线把观点长出来",
      caption: "这是页面示意图。成片是生成视频，图表上的数字和标签可能漂移。发布前请核对。",
    },
    {
      kicker: "标志动效",
      title: "标志放大，然后停住",
      caption:
        "这是页面示意图。要从你自己的标志静帧开始，请打开画布，用 Kling 3.0 或 Seedance 2.0。",
    },
  ],
  stepsTitle: "先写动效，再生成短片",
  steps: [
    {
      title: "写明图形怎么动",
      body: "动态标题、图表生长，或标志运动。写清什么入场、什么停留、怎么退出。",
    },
    {
      title: "生成一段短片",
      body: "Seedance 2.5 接收文字简报。Kling 3.0 是另一条文生视频路径。必须从静帧开始时，打开画布。",
    },
    {
      title: "看每一帧",
      body: "字形、图表标签和标志都可能漂移。这是视频模型，不是锁死的矢量渲染。",
    },
  ],
  limitsTitle: "这个页面实际生成什么",
  limits: [
    "Seedance 2.5 是文生视频，时长 4–30 秒，分辨率 480p、720p 或 1080p。它不接收参考图。",
    "Kling 3.0 Pro 是文生视频，时长 3–15 秒，画幅 16:9、9:16 或 1:1。参考图放在画布上。",
    "这个页面不提供音乐。请使用你自己有授权的音频。",
  ],
  boundary:
    "Berryon 不把 Remotion、HyperFrames、SVG 时间轴或 HTML 渲成视频，也不是 Claude Motion。",
  faqTitle: "AI 动态图形、动态文字与标志动效",
  faqs: [
    [
      "AI 动态图形生成器是什么？",
      "用来简报短图形动效：动态文字、讲解图表、标志运动。Berryon 用 Seedance 2.5 或 Kling 3.0 生成视频。它不返回 After Effects 工程、Lottie 文件或可编辑时间轴。",
    ],
    [
      "能做动态文字吗？",
      "可以，结果是一段视频。写清文案、入场方式和时长。Seedance 2.5 只收文字，时长 4 到 30 秒。生成视频里的字形可能变形。这不是排版动画。",
    ],
    [
      "能做讲解图表吗？",
      "描述图表、柱形或折线出现的顺序，以及它们要说明的观点。你得到的是短视频，不是可编辑的数据图表。发布前请核对成片里的每一个数字。",
    ],
    [
      "能让标志动起来吗？",
      "可以直接描述运动。也可以把标志静帧放到画布上，用 Kling 3.0 或 Seedance 2.0 生成。这两个模型接受参考图。Seedance 2.5 不接受。",
    ],
    [
      "能把 HTML 变成视频吗？",
      "不能。Berryon 不把 HTML、SVG 时间轴或页面截取渲成视频。成片来自视频模型。",
    ],
    [
      "这是 Claude Motion 吗？",
      "不是。Berryon 不是 Anthropic 的合作方，也不提供 Claude Motion。这个页面不渲染 Remotion。",
    ],
  ],
  relatedTitle: "生成短片",
  related,
};

const ja: MotionGraphicsCopy = {
  title: "動く文字、解説チャート、ロゴモーション | Berryon",
  description:
    "動く文字、解説チャート、ロゴの動きを書く。Berryon は Seedance 2.5 か Kling 3.0 の短い動画を返す。ベクターのタイムラインでも HTML のレンダーでもない。",
  h1: "AI モーショングラフィックス。動く文字、図表、ロゴ",
  eyebrow: "AI モーショングラフィックス生成",
  lede: "拍で入るタイトル、伸びるチャート、落ち着くロゴ。返ってくるのは短い動画です。",
  primaryCta: "Kling 3.0 でクリップを生成",
  secondaryCta: "Seedance 2.5 を開く",
  canvasCta: "キャンバスを開く",
  plansCta: "サブスクリプションを見る",
  word: "動く",
  demos: [
    {
      kicker: "キネティックタイプ",
      title: "拍に合わせて入るタイトル",
      caption:
        "ページ上の図です。Seedance 2.5 か Kling 3.0 は説明を動画にします。組版したフレームではありません。",
    },
    {
      kicker: "解説チャート",
      title: "棒と線が要点を作る",
      caption:
        "ページ上の図です。出力は生成動画なので、ラベルと数字がずれることがあります。公開前に確認してください。",
    },
    {
      kicker: "ロゴモーション",
      title: "マークが拡大して止まる",
      caption:
        "ページ上の図です。自分のロゴ静止画から始めるなら、キャンバスで Kling 3.0 か Seedance 2.0 を使います。",
    },
  ],
  stepsTitle: "動きを書いて、クリップを生成する",
  steps: [
    {
      title: "グラフィックの動きを書く",
      body: "動くタイトル、チャートの成長、ロゴの動き。何が入って、何が止まり、どう出るかを書きます。",
    },
    {
      title: "短いクリップを生成する",
      body: "この言語では Kling 3.0 が主な入口です。Seedance 2.5 のページは英語です。静止画から始めるときはキャンバスを開きます。",
    },
    {
      title: "フレームを見る",
      body: "文字、チャートのラベル、ロゴはずれることがあります。動画モデルであり、固定されたベクターレンダーではありません。",
    },
  ],
  limitsTitle: "このページが実際に生成するもの",
  limits: [
    "Seedance 2.5 はテキストから動画、4〜30 秒、480p / 720p / 1080p。参照画像は受け取りません。",
    "Kling 3.0 Pro はテキストから動画、3〜15 秒、16:9 / 9:16 / 1:1。参照画像はキャンバスで使います。",
    "このページに音源はありません。ライセンス済みの音声を用意してください。",
  ],
  boundary:
    "Berryon は Remotion、HyperFrames、SVG タイムライン、HTML を動画にレンダリングしません。Claude Motion でもありません。",
  faqTitle: "AI モーショングラフィックス、動く文字、ロゴ",
  faqs: [
    [
      "AI モーショングラフィックス生成とは？",
      "短いグラフィックモーションを頼む方法です。動く文字、解説チャート、ロゴの動き。Berryon は Seedance 2.5 か Kling 3.0 で動画を作ります。After Effects、Lottie、編集できるタイムラインは返しません。",
    ],
    [
      "キネティックタイポグラフィは作れますか？",
      "動画として作れます。文言、入り方、長さを書きます。Seedance 2.5 はテキストのみで、4〜30 秒です。生成動画の字形は崩れることがあります。組版アニメーションではありません。",
    ],
    [
      "解説チャートは作れますか？",
      "チャート、棒や線の出る順、伝えたい点を書きます。返るのは短い動画で、編集できるデータチャートではありません。公開前に数字を確認してください。",
    ],
    [
      "ロゴを動かせますか？",
      "動きを書くか、ロゴの静止画をキャンバスに置いて Kling 3.0 か Seedance 2.0 で生成します。どちらも参照画像を受けます。Seedance 2.5 は受けません。",
    ],
    [
      "HTML を動画にできますか？",
      "できません。Berryon は HTML、SVG タイムライン、ページのキャプチャを動画にしません。クリップは動画モデルから来ます。",
    ],
    [
      "Claude Motion ですか？",
      "違います。Berryon は Anthropic のパートナーではなく、Claude Motion も提供しません。このページは Remotion をレンダリングしません。",
    ],
  ],
  relatedTitle: "クリップを生成",
  related,
};

const ko: MotionGraphicsCopy = {
  title: "움직이는 글자, 차트, 로고 모션 | Berryon",
  description:
    "움직이는 글자, 설명 차트, 로고 모션을 적습니다. Berryon은 Seedance 2.5 또는 Kling 3.0 짧은 영상을 돌려줍니다. 벡터 타임라인도 HTML 렌더도 아닙니다.",
  h1: "AI 모션 그래픽. 키네틱 타입, 차트, 로고",
  eyebrow: "AI 모션 그래픽 생성기",
  lede: "박자에 들어오는 제목, 자라나는 차트, 자리에 앉는 로고. 결과는 짧은 영상입니다.",
  primaryCta: "Kling 3.0으로 클립 생성",
  secondaryCta: "Seedance 2.5 열기",
  canvasCta: "캔버스 열기",
  plansCta: "구독 플랜 보기",
  word: "모션",
  demos: [
    {
      kicker: "키네틱 타입",
      title: "박자에 맞춰 들어오는 제목",
      caption:
        "페이지 그림입니다. Seedance 2.5 또는 Kling 3.0은 설명을 영상으로 만듭니다. 조판된 프레임이 아닙니다.",
    },
    {
      kicker: "설명 차트",
      title: "막대와 선이 요점을 만듭니다",
      caption:
        "페이지 그림입니다. 결과는 생성 영상이라 라벨과 숫자가 흔들릴 수 있습니다. 게시 전에 확인하세요.",
    },
    {
      kicker: "로고 모션",
      title: "마크가 커진 뒤 멈춥니다",
      caption:
        "페이지 그림입니다. 자신의 로고 정지 화면에서 시작하려면 캔버스에서 Kling 3.0 또는 Seedance 2.0을 사용하세요.",
    },
  ],
  stepsTitle: "움직임을 적고, 클립을 생성합니다",
  steps: [
    {
      title: "그래픽이 어떻게 움직이는지 적기",
      body: "움직이는 제목, 차트 성장, 로고 움직임. 무엇이 들어오고, 무엇이 머물고, 어떻게 나가는지 적습니다.",
    },
    {
      title: "짧은 클립 생성",
      body: "이 언어에서는 Kling 3.0이 기본 입구입니다. Seedance 2.5 페이지는 영어입니다. 정지 화면에서 시작하려면 캔버스를 엽니다.",
    },
    {
      title: "프레임 확인",
      body: "글자, 차트 라벨, 로고는 흔들릴 수 있습니다. 영상 모델이며, 고정된 벡터 렌더가 아닙니다.",
    },
  ],
  limitsTitle: "이 페이지가 실제로 생성하는 것",
  limits: [
    "Seedance 2.5는 텍스트에서 영상, 4–30초, 480p / 720p / 1080p입니다. 참고 이미지는 받지 않습니다.",
    "Kling 3.0 Pro는 텍스트에서 영상, 3–15초, 16:9 / 9:16 / 1:1입니다. 참고 이미지는 캔버스에서 사용합니다.",
    "이 페이지에는 음원이 없습니다. 라이선스가 있는 오디오를 사용하세요.",
  ],
  boundary:
    "Berryon은 Remotion, HyperFrames, SVG 타임라인, HTML을 영상으로 렌더하지 않으며 Claude Motion도 아닙니다.",
  faqTitle: "AI 모션 그래픽, 움직이는 글자, 로고",
  faqs: [
    [
      "AI 모션 그래픽 생성기란?",
      "짧은 그래픽 모션을 맡기는 방법입니다. 키네틱 타입, 설명 차트, 로고 움직임. Berryon은 Seedance 2.5 또는 Kling 3.0으로 영상을 만듭니다. After Effects, Lottie, 편집 가능한 타임라인은 돌려주지 않습니다.",
    ],
    [
      "키네틱 타이포그래피를 만들 수 있나요?",
      "영상으로 만들 수 있습니다. 문구, 등장, 길이를 적으세요. Seedance 2.5는 텍스트만 받으며 4–30초입니다. 생성 영상의 글자는 변형될 수 있습니다. 조판 애니메이션이 아닙니다.",
    ],
    [
      "설명 차트를 만들 수 있나요?",
      "차트, 막대나 선이 나오는 순서, 전달할 점을 적으세요. 돌아오는 것은 짧은 영상이고, 편집 가능한 데이터 차트가 아닙니다. 게시 전에 숫자를 확인하세요.",
    ],
    [
      "로고를 움직일 수 있나요?",
      "움직임을 적거나, 로고 정지 화면을 캔버스에 두고 Kling 3.0 또는 Seedance 2.0으로 생성하세요. 둘 다 참고 이미지를 받습니다. Seedance 2.5는 받지 않습니다.",
    ],
    [
      "HTML을 영상으로 바꾸나요?",
      "바꾸지 않습니다. Berryon은 HTML, SVG 타임라인, 페이지 캡처를 영상으로 만들지 않습니다. 클립은 영상 모델에서 나옵니다.",
    ],
    [
      "Claude Motion인가요?",
      "아닙니다. Berryon은 Anthropic의 파트너가 아니고 Claude Motion도 제공하지 않습니다. 이 페이지는 Remotion을 렌더하지 않습니다.",
    ],
  ],
  relatedTitle: "클립 생성",
  related,
};

const copies: Record<MarketingLocale, MotionGraphicsCopy> = {
  en,
  "zh-CN": zh,
  ja,
  ko,
};

export function getMotionGraphicsCopy(locale: MarketingLocale): MotionGraphicsCopy {
  return copies[locale];
}

export function motionGraphicsPrimaryPath(locale: MarketingLocale) {
  if (locale === "ja" || locale === "ko") return "/kling-3-0";
  return "/seedance-2-5";
}

export function motionGraphicsSecondaryPath(locale: MarketingLocale) {
  if (locale === "ja" || locale === "ko") return "/seedance-2-5";
  return "/kling-3-0";
}
