import type { MarketingLocale } from "../../lib/i18n";
import { koGptImage2EditorialCopy } from "./gpt-image-2-pilot.ko";

type PromptLabel = {
  title: string;
  description: string;
};

type PromptLabelMap = Record<
  | "process-map-infographic"
  | "archive-e-commerce-main-image-ice-cold-cola-splash-ad"
  | "comparison-infographic"
  | "framework-matrix-card",
  PromptLabel
>;

type EditorialItem = {
  label: string;
  title: string;
  body: string;
};

type SourceLink = {
  title: string;
  meta: string;
  href: string;
};

type GalleryItem = {
  title: string;
  body: string;
  alt: string;
};

export type GptImage2EditorialCopy = {
  heroCaption: string;
  nav: readonly [string, string, string];
  evidenceEyebrow: string;
  evidenceTitle: string;
  evidenceBody: string;
  evidenceFootnote: string;
  items: Record<"yuzu" | "process" | "comparison" | "framework" | "street", GalleryItem>;
  overviewEyebrow: string;
  overviewTitle: string;
  overviewBody: string;
  overviewNote: string;
  facts: EditorialItem[];
  tryEyebrow: string;
  tryTitle: string;
  tryBody: string;
  tryBoundary: string;
  limitsEyebrow: string;
  limitsTitle: string;
  limitsBody: string;
  limits: EditorialItem[];
  sourcesEyebrow: string;
  sourcesTitle: string;
  sourcesBody: string;
  sources: SourceLink[];
  relatedGpt25: string;
};

const officialSources = {
  model: "https://developers.openai.com/api/docs/models/gpt-image-2",
  guide: "https://developers.openai.com/api/docs/guides/image-generation",
  prompting:
    "https://developers.openai.com/cookbook/examples/multimodal/image-gen-models-prompting-guide",
} as const;

export const gptImage2PilotPromptCopy = {
  en: {
    "process-map-infographic": {
      title: "Five-step process card",
      description: "Explain a practical workflow with numbered stages that still read on a phone.",
    },
    "archive-e-commerce-main-image-ice-cold-cola-splash-ad": {
      title: "Ice-cold cola splash ad",
      description:
        "A commercial product hero with splash, condensation, and a readable offer zone.",
    },
    "comparison-infographic": {
      title: "Two-column comparison card",
      description: "Lay out a tradeoff so labels and hierarchy stay readable on a phone.",
    },
    "framework-matrix-card": {
      title: "Four-quadrant direction matrix",
      description: "Packshot, scene, diagram, and social hook as four miniature directions.",
    },
  },
  "zh-CN": {
    "process-map-infographic": {
      title: "五步流程知识卡",
      description: "用编号阶段解释真实工作流，并确保手机端也能读清楚。",
    },
    "archive-e-commerce-main-image-ice-cold-cola-splash-ad": {
      title: "冰可乐飞溅主图",
      description: "带飞溅、水珠和可读卖点区的电商主视觉。",
    },
    "comparison-infographic": {
      title: "双栏对比信息图",
      description: "把取舍铺成两栏，标签和层级在手机上仍然清楚。",
    },
    "framework-matrix-card": {
      title: "四象限方向矩阵",
      description: "商品图、场景、图解、社交钩子各占一格。",
    },
  },
  ja: {
    "process-map-infographic": {
      title: "5段階のプロセスカード",
      description: "実務フローを番号付きで整理し、スマートフォンでも読める形にします。",
    },
    "archive-e-commerce-main-image-ice-cold-cola-splash-ad": {
      title: "氷コーラのスプラッシュ広告",
      description: "飛沫、結露、読みやすいオファー枠のある商品ヒーロー。",
    },
    "comparison-infographic": {
      title: "2列の比較カード",
      description: "トレードオフを整理し、ラベルと階層をスマホでも読めるようにします。",
    },
    "framework-matrix-card": {
      title: "4象限の方向マトリクス",
      description: "パックショット、シーン、図解、ソーシャルフックを4つのミニチュアに分けます。",
    },
  },
  ko: {
    "process-map-infographic": {
      title: "5단계 프로세스 카드",
      description: "실제 작업 흐름을 번호 단계로 설명하고 모바일에서도 읽히게 만듭니다.",
    },
    "archive-e-commerce-main-image-ice-cold-cola-splash-ad": {
      title: "아이스 콜라 스플래시 광고",
      description: "스플래시, 물방울, 읽히는 혜택 영역이 있는 커머스 히어로.",
    },
    "comparison-infographic": {
      title: "두 칸 비교 카드",
      description: "트레이드오프를 정리해 라벨과 위계가 폰에서도 읽히게 합니다.",
    },
    "framework-matrix-card": {
      title: "사분면 방향 매트릭스",
      description: "팩샷, 장면, 도표, 소셜 훅을 네 개의 미니 방향으로 나눕니다.",
    },
  },
} satisfies Record<MarketingLocale, PromptLabelMap>;

export const gptImage2EditorialCopy = {
  en: {
    heroCaption: "A yuzu sparkling-tea packshot and a rainy street poster — both GPT Image 2.",
    nav: ["Products", "Diagrams", "Posters"],
    evidenceEyebrow: "RECORDED RUNS",
    evidenceTitle: "What the model actually made.",
    evidenceBody:
      "Commercial stills, numbered diagrams, and a cinematic poster. Not one bottle restaged five times.",
    evidenceFootnote:
      "Each still is one saved GPT Image 2 run with a request ID — not a success-rate claim.",
    items: {
      yuzu: {
        title: "Commercial product still",
        body: "Same yuzu sparkling-tea launch brief used on the homepage compare. Packaging, condensation, and headline space you can judge.",
        alt: "GPT Image 2 product still of a yuzu sparkling tea can with condensation and launch headline space",
      },
      process: {
        title: "Numbered process card",
        body: "Five stages from brief to export. Hierarchy and labels have to survive a phone screen.",
        alt: "Vertical five-step creative process infographic on a dark editorial board",
      },
      comparison: {
        title: "Comparison layout",
        body: "Two balanced columns, short labels, and a reading order you can check at a glance.",
        alt: "Two-column comparison infographic with short labels on a dark editorial board",
      },
      framework: {
        title: "Direction matrix",
        body: "Packshot, scene, diagram, and social hook as four miniature directions on one card.",
        alt: "Square four-quadrant creative direction matrix card",
      },
      street: {
        title: "Editorial poster frame",
        body: "Rain, neon, and a crossing figure. Atmosphere first — then decide if the crop is a poster or a still.",
        alt: "Cinematic rainy street poster of a person crossing beside a warm cafe",
      },
    },
    overviewEyebrow: "THE SHORT ANSWER",
    overviewTitle: "Generate and edit. Then proof the words.",
    overviewBody:
      "OpenAI documents GPT Image 2 as text plus image in, image out — its default for new image builds when type, compositing, or photorealism matter. It is a direction you can review, not a finished art department.",
    overviewNote:
      "Parameter count, architecture, and training-compute figures are undisclosed. We do not guess them.",
    facts: [
      {
        label: "MODEL PARAMETERS",
        title: "Not disclosed",
        body: "OpenAI's public model reference does not publish a parameter count.",
      },
      {
        label: "PUBLIC SNAPSHOT",
        title: "21 Apr 2026",
        body: "The current documented snapshot is gpt-image-2-2026-04-21.",
      },
      {
        label: "INPUT → OUTPUT",
        title: "Text + image → image",
        body: "The API accepts text and image inputs and returns image output; it is not an audio or video model.",
      },
      {
        label: "CORE JOBS",
        title: "Generate + edit",
        body: "Create from a prompt or modify existing images through the image endpoints.",
      },
      {
        label: "SIZE RULE",
        title: "Flexible, within limits",
        body: "Edges must be multiples of 16, no edge over 3840 px, and the long side may be at most 3× the short side.",
      },
      {
        label: "TRANSPARENCY",
        title: "Preview support",
        body: "OpenAI documents transparent PNG and WebP output as a preview feature. This Berryon tryout does not expose the background control, so verify the returned file before relying on alpha.",
      },
    ],
    tryEyebrow: "ONE CONTROLLED TRYOUT",
    tryTitle: "Give it a real job.",
    tryBody:
      "Name the deliverable, what must be visible, and how you will judge it. The images above are starting points — swap the prompt before you spend credits.",
    tryBoundary:
      "This page runs one medium-quality output and six common aspect ratios. Image-input edits, up to four outputs, and valid custom dimensions live on the canvas route — not in this tryout.",
    limitsEyebrow: "HUMAN REVIEW REQUIRED",
    limitsTitle: "Where a person still finishes the job.",
    limitsBody:
      "Treat output as a production draft whenever words, identity, compliance, or exact geometry matter.",
    limits: [
      {
        label: "TEXT",
        title: "Proof every word",
        body: "Precise placement and clarity can still fail. Rebuild legal copy, pricing, packaging text, and final typography.",
      },
      {
        label: "CONSISTENCY",
        title: "Do not assume the next run matches",
        body: "Recurring characters and brand elements can drift across generations. Keep references and compare every result.",
      },
      {
        label: "PRECISION",
        title: "Masks are guidance",
        body: "A mask may not be followed pixel-for-pixel. Engineering diagrams, UI specs, and exact production geometry belong in deterministic tools.",
      },
      {
        label: "TIME + SCALE",
        title: "Complex jobs can take two minutes",
        body: "Outputs above 2560 × 1440 are documented as experimental. Use them deliberately and inspect at final size.",
      },
    ],
    sourcesEyebrow: "PRIMARY SOURCES",
    sourcesTitle: "Read the claims at their origin.",
    sourcesBody:
      "Model facts come from OpenAI's reference, generation guide, and prompting guide. Berryon stills are labelled as our own runs.",
    sources: [
      {
        title: "GPT Image 2 model reference",
        meta: "OpenAI API · model and rate-limit facts",
        href: officialSources.model,
      },
      {
        title: "Image generation guide",
        meta: "OpenAI API · sizes, formats, limits, editing",
        href: officialSources.guide,
      },
      {
        title: "GPT Image prompting guide",
        meta: "OpenAI Cookbook · production use cases · 21 Apr 2026",
        href: officialSources.prompting,
      },
    ],
    relatedGpt25: "See GPT Image 2.5 examples",
  },
  "zh-CN": {
    heroCaption: "柚子气泡茶商品图和雨夜街景海报，都是 GPT Image 2 的实测。",
    nav: ["商品", "图解", "海报"],
    evidenceEyebrow: "实测记录",
    evidenceTitle: "模型真正做出过什么。",
    evidenceBody: "商业静物、编号图解、电影感海报。不是同一只瓶子换五个角度。",
    evidenceFootnote: "每张图都是保存了 request ID 的一次 GPT Image 2 运行，不代表成功率。",
    items: {
      yuzu: {
        title: "商业商品静物",
        body: "与首页对比用的同一条柚子气泡茶上市 brief。包装、水珠和标题留白都可以直接判断。",
        alt: "GPT Image 2 生成的柚子气泡茶罐商品图，带水珠和上市标题留白",
      },
      process: {
        title: "编号流程卡",
        body: "从 brief 到导出的五步。层级和标签要在手机上仍然可读。",
        alt: "深色编辑底板上的竖版五步创意流程信息图",
      },
      comparison: {
        title: "对比排版",
        body: "两栏均衡、短标签、一眼能跟上的阅读顺序。",
        alt: "深色编辑底板上带短标签的双栏对比信息图",
      },
      framework: {
        title: "方向矩阵",
        body: "商品图、场景、图解、社交钩子各占一格。",
        alt: "方形四象限创意方向矩阵卡",
      },
      street: {
        title: "编辑海报画幅",
        body: "雨、霓虹、路过的人。先看氛围，再决定这格是海报还是静帧。",
        alt: "雨夜街景海报：一个人走过温暖的咖啡馆",
      },
    },
    overviewEyebrow: "先说结论",
    overviewTitle: "能生成，也能编辑。文字必须校对。",
    overviewBody:
      "OpenAI 把 GPT Image 2 写成文字加图片输入、输出图片，作为新图片应用的推荐默认，尤其适合文字、合成和写实。它给你一版值得判断的方向，不是一支自动定稿的设计团队。",
    overviewNote: "参数量、架构和训练算力未公开。这里不拿传闻数字填空。",
    facts: [
      {
        label: "模型参数量",
        title: "未公开",
        body: "OpenAI 公开模型资料没有披露参数量。",
      },
      {
        label: "公开 SNAPSHOT",
        title: "2026 年 4 月 21 日",
        body: "当前文档列出的快照是 gpt-image-2-2026-04-21。",
      },
      {
        label: "输入 → 输出",
        title: "文字 + 图片 → 图片",
        body: "API 接受文字和图片输入，输出图片；它不是音频或视频模型。",
      },
      {
        label: "核心任务",
        title: "生成 + 编辑",
        body: "既能从提示词生成，也能通过图片接口修改现有图像。",
      },
      {
        label: "尺寸规则",
        title: "灵活，但有边界",
        body: "宽高必须是 16 的倍数，单边不超过 3840 px，长边最多是短边的 3 倍。",
      },
      {
        label: "透明背景",
        title: "预览支持",
        body: "OpenAI 已把透明 PNG 和 WebP 输出列为预览功能。Berryon 本页试用暂未开放背景选项，因此依赖透明通道前要先检查实际结果。",
      },
    ],
    tryEyebrow: "做一次受控尝试",
    tryTitle: "给它一个真实任务。",
    tryBody: "说清要交付什么、画面必须出现什么、你怎么验收。上面的图是起点——花积分前先改提示词。",
    tryBoundary:
      "这个页面当前固定生成 1 张 medium 质量图片，并开放 6 个常用画幅。参考图编辑、最多 4 张输出和符合规则的自定义尺寸在画布路由里，不在本页试用。",
    limitsEyebrow: "必须人工复核",
    limitsTitle: "人要从哪里接手。",
    limitsBody: "只要涉及文字、身份、合规或精确几何，就把结果当成生产草稿。",
    limits: [
      {
        label: "文字",
        title: "逐字校对",
        body: "文字位置和清晰度仍可能出错。法律文案、价格、包装文字和最终字体排版都应重新制作。",
      },
      {
        label: "一致性",
        title: "不要默认下一张会一样",
        body: "重复角色和品牌元素在多次生成中可能漂移。保留参考素材，并逐张比较。",
      },
      {
        label: "精确度",
        title: "Mask 只是引导",
        body: "模型未必逐像素服从遮罩。工程图、UI 标注和精确生产尺寸应交给确定性工具。",
      },
      {
        label: "时间与大图",
        title: "复杂任务可能需要两分钟",
        body: "超过 2560 × 1440 的输出被官方标为实验性。要有目的地使用，并按最终尺寸检查。",
      },
    ],
    sourcesEyebrow: "一手资料",
    sourcesTitle: "结论从哪里来，可以直接打开核对。",
    sourcesBody:
      "模型事实只采用 OpenAI 的模型页、生成指南和生产 Prompt 指南；Berryon 自己跑出的图片单独标注。",
    sources: [
      {
        title: "GPT Image 2 模型资料",
        meta: "OpenAI API · 模型与速率限制",
        href: officialSources.model,
      },
      {
        title: "图片生成指南",
        meta: "OpenAI API · 尺寸、格式、限制与编辑",
        href: officialSources.guide,
      },
      {
        title: "GPT Image Prompt 指南",
        meta: "OpenAI Cookbook · 生产用例 · 2026 年 4 月 21 日",
        href: officialSources.prompting,
      },
    ],
    relatedGpt25: "查看 GPT Image 2.5 示例",
  },
  ja: {
    heroCaption: "柚子スパークリングティーの商品写真と雨の街ポスター。どちらも GPT Image 2。",
    nav: ["商品", "図解", "ポスター"],
    evidenceEyebrow: "記録済みの実行",
    evidenceTitle: "モデルが実際に作ったもの。",
    evidenceBody: "商業静物、番号付き図解、映画的ポスター。同じボトルを角度違いで並べていません。",
    evidenceFootnote:
      "各スチールは request ID を保存した GPT Image 2 の1実行です。成功率の主張ではありません。",
    items: {
      yuzu: {
        title: "商業商品スチール",
        body: "ホームページ比較と同じ柚子スパークリングティーのローンチ brief。パッケージ、結露、見出し余白を判断できます。",
        alt: "結露と見出し余白のある柚子スパークリングティー缶の GPT Image 2 商品写真",
      },
      process: {
        title: "番号付きプロセスカード",
        body: "brief から書き出しまでの5段階。階層とラベルはスマホでも読める必要があります。",
        alt: "暗いエディトリアルボード上の縦長5段階プロセス図",
      },
      comparison: {
        title: "比較レイアウト",
        body: "均衡の取れた2列、短いラベル、一目で追える読み順。",
        alt: "短いラベルの2列比較インフォグラフィック",
      },
      framework: {
        title: "方向マトリクス",
        body: "パックショット、シーン、図解、ソーシャルフックを4つのミニチュアに分けます。",
        alt: "正方形の4象限クリエイティブ方向マトリクス",
      },
      street: {
        title: "エディトリアルポスター",
        body: "雨、ネオン、横断する人物。雰囲気を見てから、ポスターかスチールかを決めます。",
        alt: "暖かいカフェ横を横切る人物の雨の街ポスター",
      },
    },
    overviewEyebrow: "先に結論",
    overviewTitle: "生成も編集もできる。文字は校正する。",
    overviewBody:
      "OpenAI は GPT Image 2 をテキスト＋画像入力、画像出力のデフォルトとして案内しています。文字、合成、写実が重要な仕事向けです。判断できる方向を作る道具であり、完成稿のデザインチームではありません。",
    overviewNote: "パラメータ数、アーキテクチャ、学習計算量は未公開です。推測しません。",
    facts: [
      {
        label: "パラメータ数",
        title: "未公開",
        body: "OpenAI の公開モデル資料にパラメータ数の記載はありません。",
      },
      {
        label: "公開 SNAPSHOT",
        title: "2026年4月21日",
        body: "現在のドキュメントにある snapshot は gpt-image-2-2026-04-21 です。",
      },
      {
        label: "入力 → 出力",
        title: "テキスト + 画像 → 画像",
        body: "API はテキストと画像を入力し、画像を出力します。音声・動画モデルではありません。",
      },
      {
        label: "主な仕事",
        title: "生成 + 編集",
        body: "プロンプトからの新規生成と、既存画像の変更に対応します。",
      },
      {
        label: "サイズ規則",
        title: "柔軟だが制約あり",
        body: "各辺は16の倍数、最大3840 px、長辺は短辺の3倍以内です。",
      },
      {
        label: "透明背景",
        title: "プレビュー対応",
        body: "OpenAI は透明 PNG / WebP 出力をプレビュー機能として案内しています。この Berryon 試用では背景設定を公開していないため、アルファを使う前に実際の出力を確認してください。",
      },
    ],
    tryEyebrow: "管理された試行",
    tryTitle: "実際の仕事を与えます。",
    tryBody:
      "納品物、必須要素、判断基準を書きます。上の画像は起点です。クレジットを使う前にプロンプトを差し替えてください。",
    tryBoundary:
      "このページは medium 品質の1出力と6つの一般的な比率に限定されています。画像入力の編集、最大4出力、有効なカスタムサイズはキャンバス側にあり、ここにはありません。",
    limitsEyebrow: "人の確認が必要",
    limitsTitle: "人が引き継ぐ場所。",
    limitsBody:
      "文字、本人性、コンプライアンス、正確な形状が重要なら、出力は完成稿ではなく制作下書きです。",
    limits: [
      {
        label: "文字",
        title: "一語ずつ校正",
        body: "配置や明瞭さは失敗することがあります。法務文、価格、包装文、最終組版は作り直します。",
      },
      {
        label: "一貫性",
        title: "次も同じとは限らない",
        body: "繰り返す人物やブランド要素は生成ごとに変わることがあります。参照素材を保ち、毎回比較します。",
      },
      {
        label: "精度",
        title: "Mask は目安",
        body: "mask をピクセル単位で守る保証はありません。設計図、UI 仕様、正確な形状は決定的なツールで作ります。",
      },
      {
        label: "時間と大判",
        title: "複雑な処理は2分かかる場合も",
        body: "2560 × 1440 を超える出力は実験的です。目的を決め、最終サイズで確認します。",
      },
    ],
    sourcesEyebrow: "一次資料",
    sourcesTitle: "主張の出典を直接確認できます。",
    sourcesBody:
      "モデルの事実は OpenAI のモデル資料、生成ガイド、制作 Prompt ガイドを使用。Berryon の出力は自社実行として分けて表示します。",
    sources: [
      {
        title: "GPT Image 2 モデル資料",
        meta: "OpenAI API · モデルと rate limit",
        href: officialSources.model,
      },
      {
        title: "画像生成ガイド",
        meta: "OpenAI API · サイズ、形式、制限、編集",
        href: officialSources.guide,
      },
      {
        title: "GPT Image Prompt ガイド",
        meta: "OpenAI Cookbook · 制作用途 · 2026年4月21日",
        href: officialSources.prompting,
      },
    ],
    relatedGpt25: "GPT Image 2.5 の作例を見る",
  },
  ko: koGptImage2EditorialCopy,
} satisfies Record<MarketingLocale, GptImage2EditorialCopy>;
