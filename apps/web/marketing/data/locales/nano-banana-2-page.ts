import type { MarketingLocale } from "../../lib/i18n";
import type { NanoBanana2FrameId } from "../nano-banana-2-assets";

export type NanoBanana2FigureCopy = {
  title: string;
  caption: string;
  body: string;
  alt: string;
};

export type NanoBanana2SourceCopy = {
  href: string;
  title: string;
  note: string;
};

export type NanoBanana2RelatedLink = {
  href: string;
  label: string;
};

export type NanoBanana2PageCopy = {
  eyebrow: string;
  tryCta: string;
  galleryTitle: string;
  galleryNote: string;
  figures: Record<NanoBanana2FrameId, NanoBanana2FigureCopy>;
  briefLabel: string;
  brief: string;
  compareTitle: string;
  compareBody: string;
  compareGptLabel: string;
  compareGptAlt: string;
  compareCta: string;
  factsTitle: string;
  factModelId: string;
  factProvider: string;
  factOutputs: string;
  factRatios: string;
  outputsValue: string;
  ratiosNote: string;
  limitsTitle: string;
  proTitle: string;
  proBody: string;
  relatedTitle: string;
  related: readonly [
    NanoBanana2RelatedLink,
    NanoBanana2RelatedLink,
    NanoBanana2RelatedLink,
    NanoBanana2RelatedLink,
  ];
  sourcesTitle: string;
  sources: readonly [
    NanoBanana2SourceCopy,
    NanoBanana2SourceCopy,
    NanoBanana2SourceCopy,
    NanoBanana2SourceCopy,
  ];
};

const sourceHrefs = [
  "https://blog.google/innovation-and-ai/technology/ai/nano-banana-2/",
  "https://deepmind.google/models/gemini-image/flash/",
  "https://storage.googleapis.com/deepmind-media/Model-Cards/Gemini-3-1-Flash-Image-Model-Card.pdf",
  "https://www.reddit.com/r/Bard/comments/1rea45x/nano_banana_2_is_real_gemini_31_flash_image_just/",
] as const;

const relatedHrefs = [
  "/gpt-image-2-vs-nano-banana-2",
  "/gpt-image-2",
  "/nano-banana-pro",
  "/app",
] as const;

const en: NanoBanana2PageCopy = {
  eyebrow: "Google · Gemini 3.1 Flash Image",
  tryCta: "Try one image",
  galleryTitle: "One published run. Two crop reads.",
  galleryNote:
    "The photograph is a Berryon Nano Banana 2 output at 1200×900 (4:3). The wide and tall frames crop that same file so a banner or strip is easier to judge. They are not additional generations. Request 4:1, 1:4, 8:1, or 1:8 when you need that ratio — one image per request.",
  figures: {
    published: {
      title: "Yuzu sparkling tea",
      caption: "Berryon Nano Banana 2 run",
      body: "A launch still: can centered, fruit on the left, a soft room behind it. The brief was published with the homepage comparison. The full prompt text was not stored with this file.",
      alt: "Berryon Nano Banana 2 still of a yuzu sparkling tea can with fruit in a soft interior",
    },
    banner: {
      title: "Banner read",
      caption: "4:1 crop preview of the same still",
      body: "A wide slice of the published 4:3 file. For a banner or ticker, request 4:1 or 8:1 as its own image.",
      alt: "Wide crop preview of the published Nano Banana 2 yuzu still, not a separate generation",
    },
    strip: {
      title: "Strip read",
      caption: "1:4 crop preview of the same still",
      body: "A tall slice of the published 4:3 file. For a story strip, request 1:4 or 1:8 as its own image.",
      alt: "Tall crop preview of the published Nano Banana 2 yuzu still, not a separate generation",
    },
  },
  briefLabel: "Published brief",
  brief:
    "A launch image for yuzu sparkling tea. Compare the can, fruit, lighting, and space for a headline.",
  compareTitle: "Same brief, GPT Image 2",
  compareBody:
    "This sibling still is GPT Image 2, not another Nano Banana 2 run. Open the comparison before you pick a direction.",
  compareGptLabel: "GPT Image 2",
  compareGptAlt: "GPT Image 2 result for the same yuzu sparkling tea brief",
  compareCta: "Compare the two stills",
  factsTitle: "What the registered route exposes",
  factModelId: "Model id",
  factProvider: "Provider",
  factOutputs: "Each request",
  factRatios: "Aspect ratios",
  outputsValue: "1 image",
  ratiosNote:
    "Unusual ratios include 1:4, 4:1, 1:8, and 8:1. Not a background remover. Not a batch generator.",
  limitsTitle: "Keep the job narrow",
  proTitle: "Pro is a different model",
  proBody:
    "Nano Banana Pro is Gemini 3 Pro Image, for illustrated explainers and packaging text. This page is Flash: speed and unusual crops.",
  relatedTitle: "Continue from here",
  related: [
    { href: relatedHrefs[0], label: "GPT Image 2 vs Nano Banana 2" },
    { href: relatedHrefs[1], label: "GPT Image 2" },
    { href: relatedHrefs[2], label: "Nano Banana Pro" },
    { href: relatedHrefs[3], label: "Open the canvas" },
  ],
  sourcesTitle: "Official notes",
  sources: [
    {
      href: sourceHrefs[0],
      title: "Nano Banana 2 launch article",
      note: "Google's article. Nano Banana 2 is the community name for Gemini 3.1 Flash Image.",
    },
    {
      href: sourceHrefs[1],
      title: "Gemini 3.1 Flash Image model page",
      note: "DeepMind model page for this Flash image model.",
    },
    {
      href: sourceHrefs[2],
      title: "Gemini 3.1 Flash Image model card",
      note: "Model card for evaluation and safety context.",
    },
    {
      href: sourceHrefs[3],
      title: "Community discussion",
      note: "A community thread about the rollout. Not a Berryon result.",
    },
  ],
};

const zh: NanoBanana2PageCopy = {
  eyebrow: "Google · Gemini 3.1 Flash Image",
  tryCta: "试生成一张",
  galleryTitle: "一张已发布的成片，两种画幅读法",
  galleryNote:
    "这张照片是 Berryon 上的香蕉2输出，1200×900（4:3）。宽条和竖条裁的是同一文件，方便判断条幅和长条，不是另一次生成。需要 4:1、1:4、8:1 或 1:8 时，请按那个画幅再请求一张。",
  figures: {
    published: {
      title: "柚子气泡茶",
      caption: "Berryon 香蕉2成片",
      body: "新品主视觉：罐子居中，左侧是柚子，背景是柔和的室内。这条 brief 随首页对比一起发布。完整提示词没有和文件一起存档。",
      alt: "Berryon 香蕉2生成的柚子气泡茶罐，左侧有柚子，背景是柔和的室内",
    },
    banner: {
      title: "条幅读法",
      caption: "同一张成片的 4:1 裁切预览",
      body: "从已发布的 4:3 文件切出宽条。做条幅或长条时，请单独请求 4:1 或 8:1。",
      alt: "同一张香蕉2柚子气泡茶静帧的宽幅裁切预览，不是另一次生成",
    },
    strip: {
      title: "长条读法",
      caption: "同一张成片的 1:4 裁切预览",
      body: "从已发布的 4:3 文件切出竖条。做故事长条时，请单独请求 1:4 或 1:8。",
      alt: "同一张香蕉2柚子气泡茶静帧的竖幅裁切预览，不是另一次生成",
    },
  },
  briefLabel: "已发布的 brief",
  brief: "一张柚子气泡茶新品宣传图。比较罐身、水果、光线，以及能放标题的空间。",
  compareTitle: "同一条 brief 的 GPT Image 2",
  compareBody: "旁边这张是 GPT Image 2，不是另一张香蕉2。选方向之前先看对比。",
  compareGptLabel: "GPT Image 2",
  compareGptAlt: "同一条柚子气泡茶 brief 的 GPT Image 2 成片，仅作对比",
  compareCta: "并排看这两张静帧",
  factsTitle: "登记路由实际提供的能力",
  factModelId: "模型 ID",
  factProvider: "供应商",
  factOutputs: "每次请求",
  factRatios: "画幅",
  outputsValue: "1 张图",
  ratiosNote: "非常规画幅包含 1:4、4:1、1:8、8:1。不是去背景，也不是批量生成。",
  limitsTitle: "把任务收窄",
  proTitle: "Pro 是另一个模型",
  proBody:
    "Nano Banana Pro 是 Gemini 3 Pro Image，适合图解和包装文字。这一页是 Flash：速度和非常规画幅。",
  relatedTitle: "接着看",
  related: [
    { href: relatedHrefs[0], label: "GPT Image 2 对比香蕉2" },
    { href: relatedHrefs[1], label: "GPT Image 2" },
    { href: relatedHrefs[2], label: "Nano Banana Pro" },
    { href: relatedHrefs[3], label: "打开画布" },
  ],
  sourcesTitle: "官方说明",
  sources: [
    {
      href: sourceHrefs[0],
      title: "Nano Banana 2 发布文章",
      note: "Google 的文章。香蕉2是 Gemini 3.1 Flash Image 的社区叫法。",
    },
    {
      href: sourceHrefs[1],
      title: "Gemini 3.1 Flash Image 模型页",
      note: "DeepMind 上这个 Flash 图像模型的页面。",
    },
    {
      href: sourceHrefs[2],
      title: "Gemini 3.1 Flash Image 模型卡",
      note: "评估与安全背景的模型卡。",
    },
    {
      href: sourceHrefs[3],
      title: "社区讨论",
      note: "关于上线的社区讨论，不是 Berryon 的结果。",
    },
  ],
};

const ja: NanoBanana2PageCopy = {
  eyebrow: "Google · Gemini 3.1 Flash Image",
  tryCta: "1枚試す",
  galleryTitle: "公開済みの1枚と、2つの切り抜き",
  galleryNote:
    "この写真は Berryon の Nano Banana 2 出力で、1200×900（4:3）です。横長と縦長は同じファイルの切り抜きで、バナーやストリップの見え方を確認するためのものです。別生成ではありません。4:1、1:4、8:1、1:8 が必要なら、その比率で1枚ずつリクエストしてください。",
  figures: {
    published: {
      title: "柚子スパークリングティー",
      caption: "Berryon Nano Banana 2 の出力",
      body: "発売ビジュアルです。缶が中央、左に果実、背景は柔らかい室内。ブリーフはホームページの比較と一緒に公開されています。全文プロンプトはこのファイルと一緒には保存されていません。",
      alt: "Berryon の Nano Banana 2 で生成した柚子スパークリングティーの缶。左に果実、背景は柔らかい室内",
    },
    banner: {
      title: "バナーの見え方",
      caption: "同じ画像の 4:1 切り抜きプレビュー",
      body: "公開済み 4:3 から切った横長です。バナーやティッカーには 4:1 または 8:1 を別リクエストしてください。",
      alt: "公開済み Nano Banana 2 柚子画像の横長切り抜き。別生成ではない",
    },
    strip: {
      title: "ストリップの見え方",
      caption: "同じ画像の 1:4 切り抜きプレビュー",
      body: "公開済み 4:3 から切った縦長です。ストーリーストリップには 1:4 または 1:8 を別リクエストしてください。",
      alt: "公開済み Nano Banana 2 柚子画像の縦長切り抜き。別生成ではない",
    },
  },
  briefLabel: "公開済みブリーフ",
  brief: "柚子スパークリングティーの発売画像。缶、果実、光、見出し用の余白を比べる。",
  compareTitle: "同じブリーフの GPT Image 2",
  compareBody:
    "隣の画像は GPT Image 2 です。Nano Banana 2 の別出力ではありません。方向を決める前に比較を開いてください。",
  compareGptLabel: "GPT Image 2",
  compareGptAlt: "同じ柚子スパークリングティーのブリーフによる GPT Image 2 の結果",
  compareCta: "2枚を並べて見る",
  factsTitle: "登録ルートが公開していること",
  factModelId: "モデル ID",
  factProvider: "プロバイダ",
  factOutputs: "1リクエスト",
  factRatios: "アスペクト比",
  outputsValue: "画像1枚",
  ratiosNote:
    "特殊比率には 1:4、4:1、1:8、8:1 が含まれます。背景削除でも、バッチ生成でもありません。",
  limitsTitle: "仕事は一つに絞る",
  proTitle: "Pro は別モデル",
  proBody:
    "Nano Banana Pro は Gemini 3 Pro Image で、図解やパッケージ文字向けです。このページは Flash：速さと特殊な画角です。",
  relatedTitle: "次に見る",
  related: [
    { href: relatedHrefs[0], label: "GPT Image 2 と Nano Banana 2 を比較" },
    { href: relatedHrefs[1], label: "GPT Image 2" },
    { href: relatedHrefs[2], label: "Nano Banana Pro" },
    { href: relatedHrefs[3], label: "キャンバスを開く" },
  ],
  sourcesTitle: "公式メモ",
  sources: [
    {
      href: sourceHrefs[0],
      title: "Nano Banana 2 発表記事",
      note: "Google の記事。Nano Banana 2 は Gemini 3.1 Flash Image のコミュニティ名です。",
    },
    {
      href: sourceHrefs[1],
      title: "Gemini 3.1 Flash Image モデルページ",
      note: "この Flash 画像モデルの DeepMind ページです。",
    },
    {
      href: sourceHrefs[2],
      title: "Gemini 3.1 Flash Image モデルカード",
      note: "評価と安全性の文脈をまとめたモデルカードです。",
    },
    {
      href: sourceHrefs[3],
      title: "コミュニティの議論",
      note: "公開についてのコミュニティスレッドです。Berryon の結果ではありません。",
    },
  ],
};

const ko: NanoBanana2PageCopy = {
  eyebrow: "Google · Gemini 3.1 Flash Image",
  tryCta: "이미지 한 장 시험",
  galleryTitle: "공개된 한 장, 두 가지 크롭",
  galleryNote:
    "이 사진은 Berryon의 Nano Banana 2 출력으로 1200×900(4:3)입니다. 가로와 세로는 같은 파일을 자른 미리보기이며, 배너나 스트립이 어떻게 보이는지 판단하기 위한 것입니다. 별도 생성이 아닙니다. 4:1, 1:4, 8:1, 1:8이 필요하면 그 비율로 한 장씩 요청하세요.",
  figures: {
    published: {
      title: "유자 스파클링 티",
      caption: "Berryon Nano Banana 2 결과",
      body: "출시 스틸입니다. 캔이 중앙에 있고 왼쪽에 과일이 있으며 배경은 부드러운 실내입니다. 브리프는 홈 비교와 함께 공개되었습니다. 전체 프롬프트는 이 파일과 함께 보관되지 않았습니다.",
      alt: "Berryon Nano Banana 2로 만든 유자 스파클링 티 캔. 왼쪽에 과일, 배경은 부드러운 실내",
    },
    banner: {
      title: "배너로 읽기",
      caption: "같은 스틸의 4:1 크롭 미리보기",
      body: "공개된 4:3 파일의 가로 조각입니다. 배너나 티커는 4:1 또는 8:1로 따로 요청하세요.",
      alt: "공개된 Nano Banana 2 유자 스틸의 가로 크롭 미리보기. 별도 생성이 아님",
    },
    strip: {
      title: "스트립으로 읽기",
      caption: "같은 스틸의 1:4 크롭 미리보기",
      body: "공개된 4:3 파일의 세로 조각입니다. 스토리 스트립은 1:4 또는 1:8로 따로 요청하세요.",
      alt: "공개된 Nano Banana 2 유자 스틸의 세로 크롭 미리보기. 별도 생성이 아님",
    },
  },
  briefLabel: "공개된 브리프",
  brief: "유자 스파클링 티 출시 이미지. 캔, 과일, 조명, 헤드라인 여백을 비교한다.",
  compareTitle: "같은 브리프의 GPT Image 2",
  compareBody:
    "옆 이미지는 GPT Image 2입니다. 또 다른 Nano Banana 2 결과가 아닙니다. 방향을 고르기 전에 비교를 여세요.",
  compareGptLabel: "GPT Image 2",
  compareGptAlt: "같은 유자 스파클링 티 브리프의 GPT Image 2 결과",
  compareCta: "두 스틸을 나란히 보기",
  factsTitle: "등록된 경로가 제공하는 것",
  factModelId: "모델 ID",
  factProvider: "공급자",
  factOutputs: "요청마다",
  factRatios: "화면비",
  outputsValue: "이미지 1장",
  ratiosNote: "특수 화면비에는 1:4, 4:1, 1:8, 8:1이 있습니다. 배경 제거도, 배치 생성도 아닙니다.",
  limitsTitle: "작업은 하나로",
  proTitle: "Pro는 다른 모델",
  proBody:
    "Nano Banana Pro는 Gemini 3 Pro Image이며 설명 그림과 패키지 글자에 맞습니다. 이 페이지는 Flash입니다. 속도와 특이한 크롭.",
  relatedTitle: "이어서 보기",
  related: [
    { href: relatedHrefs[0], label: "GPT Image 2와 Nano Banana 2 비교" },
    { href: relatedHrefs[1], label: "GPT Image 2" },
    { href: relatedHrefs[2], label: "Nano Banana Pro" },
    { href: relatedHrefs[3], label: "캔버스 열기" },
  ],
  sourcesTitle: "공식 메모",
  sources: [
    {
      href: sourceHrefs[0],
      title: "Nano Banana 2 발표 글",
      note: "Google 글입니다. Nano Banana 2는 Gemini 3.1 Flash Image의 커뮤니티 이름입니다.",
    },
    {
      href: sourceHrefs[1],
      title: "Gemini 3.1 Flash Image 모델 페이지",
      note: "이 Flash 이미지 모델의 DeepMind 페이지입니다.",
    },
    {
      href: sourceHrefs[2],
      title: "Gemini 3.1 Flash Image 모델 카드",
      note: "평가와 안전 맥락을 담은 모델 카드입니다.",
    },
    {
      href: sourceHrefs[3],
      title: "커뮤니티 논의",
      note: "출시에 대한 커뮤니티 스레드입니다. Berryon 결과가 아닙니다.",
    },
  ],
};

export const nanoBanana2PageCopy: Record<MarketingLocale, NanoBanana2PageCopy> = {
  en,
  "zh-CN": zh,
  ja,
  ko,
};
