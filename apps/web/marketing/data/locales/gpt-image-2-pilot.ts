import type { MarketingLocale } from "../../lib/i18n";
import { koGptImage2EditorialCopy } from "./gpt-image-2-pilot.ko";

type PromptLabel = {
  title: string;
  description: string;
};

type PromptLabelMap = Record<
  "volt-lane-sneakers" | "northframe-desk" | "harbor-300-exploded" | "fog-overpass-poster",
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
  strip: string;
};

export type GptImage2EditorialCopy = {
  heroCaption: string;
  proofCaption: string;
  nav: readonly [string, string, string];
  evidenceEyebrow: string;
  evidenceTitle: string;
  evidenceBody: string;
  evidenceFootnote: string;
  items: Record<"packshot" | "editorial" | "schematic" | "poster", GalleryItem>;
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
    "volt-lane-sneakers": {
      title: "Titanium field-watch packshot",
      description: "Brushed titanium field watch on wet dark stone under hard commercial light.",
    },
    "northframe-desk": {
      title: "Rangefinder desk editorial",
      description: "Lived-in creative desk with a rangefinder camera, sketchbook, and espresso.",
    },
    "harbor-300-exploded": {
      title: "Exploded sneaker schematic",
      description:
        "Museum-board exploded runner with part callouts — not a five-step process card.",
    },
    "fog-overpass-poster": {
      title: "Harbor dawn still",
      description: "Industrial crane silhouette over foggy water under peach dawn light.",
    },
  },
  "zh-CN": {
    "volt-lane-sneakers": {
      title: "钛金属野战表商品图",
      description: "拉丝钛表、奶油表盘，湿润深色石面，硬光商业静物。",
    },
    "northframe-desk": {
      title: "旁轴相机桌面静物",
      description: "旁轴相机、速写本与咖啡，像刚离开的创作桌。",
    },
    "harbor-300-exploded": {
      title: "球鞋爆炸示意图",
      description: "博物馆图录式零件标注的跑鞋结构图，不是五步流程卡。",
    },
    "fog-overpass-poster": {
      title: "港湾黎明静帧",
      description: "工业吊车剪影、雾面水面与桃色黎明天空。",
    },
  },
  ja: {
    "volt-lane-sneakers": {
      title: "チタン製フィールドウォッチの商品写真",
      description: "ブラシ仕上げのチタンウォッチを濡れた暗い石の上に置いた商業静物。",
    },
    "northframe-desk": {
      title: "レンジファインダーの机",
      description: "レンジファインダー、スケッチブック、エスプレッソがある制作机。",
    },
    "harbor-300-exploded": {
      title: "スニーカー分解図",
      description: "博物館ボードの部品注記付きランナー分解図。5段階フローではありません。",
    },
    "fog-overpass-poster": {
      title: "港の夜明けの静帧",
      description: "工業クレーンのシルエット、霧の水面、桃色の夜明け。",
    },
  },
  ko: {
    "volt-lane-sneakers": {
      title: "티타늄 필드 워치 팩샷",
      description: "브러시드 티타늄 워치를 젖은 어두운 돌 위에 둔 커머스 스틸.",
    },
    "northframe-desk": {
      title: "레인지파인더 데스크 스틸",
      description: "레인지파인더, 스케치북, 에스프레소가 있는 작업 책상.",
    },
    "harbor-300-exploded": {
      title: "스니커 분해도",
      description: "박물관 보드식 부품 콜아웃 러너 분해도. 5단계 프로세스 카드가 아닙니다.",
    },
    "fog-overpass-poster": {
      title: "항구 새벽 스틸",
      description: "산업용 크레인 실루엣, 안개 낀 수면, 복숭아빛 새벽 하늘.",
    },
  },
} satisfies Record<MarketingLocale, PromptLabelMap>;

export const gptImage2EditorialCopy = {
  en: {
    heroCaption: "Open a still to see the full frame below.",
    proofCaption: "Four real GPT Image 2 runs. Not a success-rate claim.",
    nav: ["Products", "Schematics", "Posters"],
    evidenceEyebrow: "GALLERY",
    evidenceTitle: "Four jobs you can judge.",
    evidenceBody:
      "Commercial stills, a museum exploded-view, and a cinematic poster. Not one bottle restaged five times.",
    evidenceFootnote:
      "Each still is a production brief for GPT Image 2 — not a success-rate claim.",
    items: {
      packshot: {
        title: "Titanium field watch",
        strip: "Watch packshot",
        body: "Brushed case, cream dial, wet basalt — a commercial packshot you can actually critique.",
        alt: "GPT Image 2 product still of a titanium field watch on wet dark stone",
      },
      editorial: {
        title: "Rangefinder desk editorial",
        strip: "Desk editorial",
        body: "Camera, charcoal sketches, espresso ring — a lived-in creative desk, not a catalog set.",
        alt: "Editorial desk still life with a rangefinder camera, sketchbook, and espresso cup",
      },
      schematic: {
        title: "Exploded sneaker schematic",
        strip: "Sneaker schematic",
        body: "Museum-board part callouts for an original runner — structure you can read, not a five-step workflow slide.",
        alt: "Exploded technical illustration of a chunky sneaker with labeled parts on archival paper",
      },
      poster: {
        title: "Harbor dawn frame",
        strip: "Harbor poster",
        body: "Crane silhouette, fog, peach sky — a short-film still before it becomes a poster.",
        alt: "Cinematic dawn harbor with an industrial crane silhouette over foggy water",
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
    tryTitle: "Describe a subject. Pick a style.",
    tryBody:
      "Keep your own idea — food, a panda, a street. Hover a style to preview it, then generate. The selected look is applied to your prompt.",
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
    heroCaption: "点开缩略图，可在下方看完整画面。",
    proofCaption: "四张均为 GPT Image 2 实测，不代表成功率。",
    nav: ["商品", "结构图", "海报"],
    evidenceEyebrow: "画廊",
    evidenceTitle: "四张可以直接判断的图。",
    evidenceBody: "商业静物、博物馆爆炸图、电影感海报。不是同一只瓶子换五个角度。",
    evidenceFootnote: "每张图都是给 GPT Image 2 的制作 brief，不代表成功率。",
    items: {
      packshot: {
        title: "钛金属野战表",
        strip: "腕表商品图",
        body: "拉丝表壳、奶油表盘、湿玄武岩——一张可以直接挑刺的商业静物。",
        alt: "GPT Image 2 生成的钛金属野战表商品图，置于湿润深色石面",
      },
      editorial: {
        title: "旁轴相机桌面静物",
        strip: "桌面静物",
        body: "相机、炭笔速写、咖啡渍——像导演刚离开的桌子，不是白底目录。",
        alt: "旁轴相机、速写本与咖啡杯组成的编辑桌面静物",
      },
      schematic: {
        title: "球鞋爆炸示意图",
        strip: "球鞋爆炸图",
        body: "博物馆图录式的零件标注——可读的结构，而不是五步流程 PPT。",
        alt: "原创新颖球鞋的爆炸结构图，带零件标注，铺在米白档案纸上",
      },
      poster: {
        title: "港湾黎明静帧",
        strip: "港湾海报",
        body: "吊车剪影、雾、桃色天空——先是短片静帧，再谈要不要做成海报。",
        alt: "工业港湾黎明：橙色吊车剪影与雾面水面",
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
    tryTitle: "写下主题，选一种风格。",
    tryBody:
      "用你自己的想法——食物、熊猫、街道。悬停风格看预览，再生成。所选风格会套用到你的提示词上。",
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
    heroCaption: "サムネイルを開くと、下の全体フレームに移動します。",
    proofCaption: "4枚とも GPT Image 2 の実生成です。成功率の主張ではありません。",
    nav: ["商品", "分解図", "ポスター"],
    evidenceEyebrow: "ギャラリー",
    evidenceTitle: "判断できる4つの仕事。",
    evidenceBody:
      "商業静物、博物館の分解図、映画的ポスター。同じボトルを角度違いで並べていません。",
    evidenceFootnote:
      "各スチールは GPT Image 2 向けの制作 brief です。成功率の主張ではありません。",
    items: {
      packshot: {
        title: "チタン製フィールドウォッチ",
        strip: "時計の商品写真",
        body: "ブラシ仕上げのケース、クリーム文字盤、濡れた玄武岩。批評できる商品写真。",
        alt: "濡れた暗い石の上のチタン製フィールドウォッチの GPT Image 2 商品写真",
      },
      editorial: {
        title: "レンジファインダーの机",
        strip: "机の静物",
        body: "カメラ、木炭素描、コーヒーステイン。カタログではなく現場の机。",
        alt: "レンジファインダーとスケッチブック、エスプレッソのある机の静物",
      },
      schematic: {
        title: "スニーカー分解図",
        strip: "スニーカー分解図",
        body: "ミュージアムボードの部品注記。5段階フロー図ではない。",
        alt: "ラベル付き部品が浮かぶチャンキースニーカーの分解テクニカルイラスト",
      },
      poster: {
        title: "港の夜明け",
        strip: "港のポスター",
        body: "クレーンのシルエット、霧、桃色の空。短編の1コマ。",
        alt: "霧の水面にクレーンが浮かぶ港の夜明けのシネマティックなフレーム",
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
    tryTitle: "モチーフを書いて、スタイルを選ぶ。",
    tryBody:
      "食べ物、パンダ、街並みなど、自分のアイデアのまま。スタイルにカーソルを乗せてプレビューし、生成します。選んだ見た目がプロンプトにかかります。",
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
