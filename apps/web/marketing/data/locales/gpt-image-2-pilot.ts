import type { MarketingLocale } from "../../lib/i18n";
import { koGptImage2EditorialCopy } from "./gpt-image-2-pilot.ko";

type PromptLabel = {
  title: string;
  description: string;
};

type PromptLabelMap = Record<"process-map-infographic", PromptLabel>;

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

export type GptImage2EditorialCopy = {
  overviewEyebrow: string;
  overviewTitle: string;
  overviewBody: string;
  overviewNote: string;
  facts: EditorialItem[];
  fitEyebrow: string;
  fitTitle: string;
  fitBody: string;
  useCases: EditorialItem[];
  evidenceEyebrow: string;
  evidenceTitle: string;
  evidenceBody: string;
  evidenceFootnote: string;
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
  },
  "zh-CN": {
    "process-map-infographic": {
      title: "五步流程知识卡",
      description: "用编号阶段解释真实工作流，并确保手机端也能读清楚。",
    },
  },
  ja: {
    "process-map-infographic": {
      title: "5段階のプロセスカード",
      description: "実務フローを番号付きで整理し、スマートフォンでも読める形にします。",
    },
  },
  ko: {
    "process-map-infographic": {
      title: "5단계 프로세스 카드",
      description: "실제 작업 흐름을 번호 단계로 설명하고 모바일에서도 읽히게 만듭니다.",
    },
  },
} satisfies Record<MarketingLocale, PromptLabelMap>;

export const gptImage2EditorialCopy = {
  en: {
    overviewEyebrow: "THE SHORT ANSWER",
    overviewTitle: "A generation-and-editing model, not an automatic design department.",
    overviewBody:
      "OpenAI positions GPT Image 2 as its default for new image builds, especially when text, compositing, photorealism, or fewer retries matter. That makes it useful for producing a direction you can judge—not for skipping art direction or final review.",
    overviewNote:
      "Parameter count, architecture, and training-compute figures have not been published by OpenAI. We mark them undisclosed instead of guessing.",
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
    fitEyebrow: "WHERE IT FITS",
    fitTitle: "Four production jobs worth testing first.",
    fitBody:
      "These are not generic categories. They are the workflows OpenAI documents and the kinds of structures our recorded outputs can begin to test.",
    useCases: [
      {
        label: "01 · CAMPAIGN SYSTEMS",
        title: "Turn a brief into directions",
        body: "Explore ad concepts, campaign key art, product mockups, and social variants before committing a team to one route.",
      },
      {
        label: "02 · STRUCTURED VISUALS",
        title: "Draft diagrams and infographics",
        body: "Use explicit hierarchy, panel, label, and reading-order instructions to make a first visual draft for decks or editorial assets.",
      },
      {
        label: "03 · REFERENCE-LED EDITS",
        title: "Change one thing at a time",
        body: "Rework lighting, weather, material, styling, or composition while stating what must remain unchanged. The full API supports image inputs; this page does not yet expose them.",
      },
      {
        label: "04 · SOCIAL CREATIVE",
        title: "Test a format before polishing",
        body: "Make portrait ads, short-copy posters, story frames, comics, or event cards, then move the selected direction into a design tool.",
      },
    ],
    evidenceEyebrow: "BERRYON FIELD NOTES",
    evidenceTitle: "Three recorded outputs, each asking a different question.",
    evidenceBody:
      "The campaign map checks a wide multi-zone composition. The process card checks a vertical numbered structure. The street frame checks atmosphere and narrative. None is a repeat of the same product setup.",
    evidenceFootnote:
      "Each card is one recorded run with a saved request ID—not a benchmark, success-rate claim, or promise of repeatability.",
    tryEyebrow: "RUN ONE CONTROLLED TRYOUT",
    tryTitle: "Now give it a real job.",
    tryBody:
      "Choose a concrete deliverable, name what must be visible, define the composition, and add a short review checklist. Judge the image against the task—not against the model name.",
    tryBoundary:
      "This page currently runs one medium-quality output and exposes six common aspect ratios. Berryon's core route can request up to four outputs and custom valid dimensions, but those controls are not exposed here.",
    limitsEyebrow: "HUMAN REVIEW REQUIRED",
    limitsTitle: "Where the model still needs a finish line.",
    limitsBody:
      "The official guide is unusually clear about the remaining gaps. Treat the output as a production draft whenever words, identity, compliance, or exact geometry matter.",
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
      "We use OpenAI's own model reference, generation guide, and production prompting guide for facts. Berryon's output cards are labelled separately as our own runs.",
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
  },
  "zh-CN": {
    overviewEyebrow: "先说结论",
    overviewTitle: "它是生成与编辑模型，不是一支自动完成定稿的设计团队。",
    overviewBody:
      "OpenAI 把 GPT Image 2 作为新图片应用的推荐默认模型，尤其适合文字较多、需要合成、追求写实，或希望减少反复重跑的任务。它的价值是更快拿到一版值得判断的方向，而不是跳过创意判断和成稿检查。",
    overviewNote:
      "OpenAI 没有公开参数量、模型架构和训练算力。这里明确写“未公开”，不拿传闻数字填空。",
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
    fitEyebrow: "适合放在哪个环节",
    fitTitle: "最值得优先试的四类生产任务。",
    fitBody:
      "这不是泛泛的“什么都能画”。它们来自 OpenAI 的生产指引，也对应了我们现有实测能够开始验证的视觉结构。",
    useCases: [
      {
        label: "01 · CAMPAIGN 系统",
        title: "把一个 brief 展开成可选方向",
        body: "在团队投入精修前，先探索广告概念、主视觉、商品 mockup 和社媒变体，判断哪一条路值得继续。",
      },
      {
        label: "02 · 结构化视觉",
        title: "先做信息图和图解草稿",
        body: "明确层级、分区、标签和阅读顺序，让模型产出 deck 单页、知识卡或编辑内容的第一版。",
      },
      {
        label: "03 · 参考图编辑",
        title: "一次只改一个变量",
        body: "修改光线、天气、材质、造型或构图，同时说清哪些东西绝对不能变。完整 API 支持图片输入，但这个试用页暂未开放。",
      },
      {
        label: "04 · 社媒创意",
        title: "先验证格式，再进入精修",
        body: "尝试竖版广告、短文案海报、Story 画面、漫画或活动卡片，再把选中的方向交给设计工具定稿。",
      },
    ],
    evidenceEyebrow: "BERRYON 实测记录",
    evidenceTitle: "三条已记录输出，分别回答三个不同问题。",
    evidenceBody:
      "Campaign 图测试横向多分区构图；流程卡测试竖版编号结构；雨夜画面测试氛围与叙事。没有拿同一瓶产品换角度凑数量。",
    evidenceFootnote:
      "每张图只代表一次保存了 request ID 的真实运行，不代表成功率、横向基准或下一次一定能复现。",
    tryEyebrow: "做一次受控尝试",
    tryTitle: "现在给它一个真实任务。",
    tryBody:
      "说清要交付什么、画面必须出现什么、构图如何组织，以及你准备用什么标准检查。最后按任务判断图片，而不是按模型名字判断。",
    tryBoundary:
      "这个页面当前固定生成 1 张 medium 质量图片，并开放 6 个常用画幅。Berryon 核心生成路由支持最多 4 张和符合规则的自定义尺寸，但这些控制项尚未在本页开放。",
    limitsEyebrow: "必须人工复核",
    limitsTitle: "模型做到哪一步，人要从哪里接手。",
    limitsBody:
      "官方文档对剩余问题写得很明确。只要涉及文字、身份、合规或精确几何，就应该把结果当成生产草稿，而不是最终文件。",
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
      "模型事实只采用 OpenAI 的模型页、生成指南和生产 Prompt 指南；Berryon 自己跑出的图片则单独标注，不混成官方结论。",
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
  },
  ja: {
    overviewEyebrow: "先に結論",
    overviewTitle: "生成と編集のモデルであり、自動で完成稿まで作るデザインチームではありません。",
    overviewBody:
      "OpenAI は GPT Image 2 を新しい画像開発の推奨デフォルトと位置づけています。文字、合成、写実性、再試行を減らしたい仕事に向きます。価値は判断できる方向を早く作ることで、アートディレクションや最終確認を省くことではありません。",
    overviewNote:
      "パラメータ数、アーキテクチャ、学習計算量は OpenAI から公開されていません。推測せず「未公開」と記載します。",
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
    fitEyebrow: "向いている工程",
    fitTitle: "最初に試す価値がある4つの制作タスク。",
    fitBody:
      "「何でも描ける」という話ではありません。OpenAI の制作ガイドと、私たちの記録済み出力で検証を始められる構造に絞ります。",
    useCases: [
      {
        label: "01 · キャンペーン設計",
        title: "briefを複数の方向へ展開",
        body: "チームが精制作へ入る前に、広告案、キービジュアル、商品 mockup、SNS 展開を比較します。",
      },
      {
        label: "02 · 構造化ビジュアル",
        title: "図解とインフォグラフィックの下書き",
        body: "階層、区画、ラベル、読む順番を指定し、deck や編集コンテンツの第一案を作ります。",
      },
      {
        label: "03 · 参照画像編集",
        title: "一度に一つだけ変える",
        body: "照明、天候、素材、スタイリング、構図を変更し、維持する要素を明記します。完全な API は画像入力に対応しますが、この試用ページにはまだありません。",
      },
      {
        label: "04 · SNS クリエイティブ",
        title: "磨く前にフォーマットを試す",
        body: "縦型広告、短文ポスター、Story、コミック、イベントカードを作り、選んだ方向をデザインツールで完成させます。",
      },
    ],
    evidenceEyebrow: "BERRYON 実測ノート",
    evidenceTitle: "記録済みの3出力で、別々の問いを検証。",
    evidenceBody:
      "キャンペーン図は横長の複数区画、プロセスカードは縦長の番号構造、夜景は雰囲気と物語を確認します。同じ商品構図の繰り返しではありません。",
    evidenceFootnote:
      "各カードは request ID を保存した1回の実行です。成功率、比較ベンチマーク、再現性を保証するものではありません。",
    tryEyebrow: "管理された試行",
    tryTitle: "次は実際の仕事を与えます。",
    tryBody:
      "納品物、必須要素、構図、確認項目を明記します。モデル名ではなく、仕事の条件に対して画像を評価してください。",
    tryBoundary:
      "このページは medium 品質の1出力と6つの一般的な比率に限定されています。Berryon のコアルートは最大4出力と有効なカスタムサイズに対応しますが、ここでは未公開です。",
    limitsEyebrow: "人の確認が必要",
    limitsTitle: "モデルの終点と、人が引き継ぐ場所。",
    limitsBody:
      "公式ガイドは残る課題を明記しています。文字、本人性、コンプライアンス、正確な形状が重要なら、出力は完成稿ではなく制作下書きです。",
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
  },
  ko: koGptImage2EditorialCopy,
} satisfies Record<MarketingLocale, GptImage2EditorialCopy>;
