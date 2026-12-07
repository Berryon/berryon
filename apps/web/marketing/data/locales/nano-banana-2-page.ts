import type { MarketingLocale } from "../../lib/i18n";
import type { NanoBanana2ShowcaseId } from "../nano-banana-2-assets";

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

export type NanoBanana2PageCopy = {
  productName: string;
  eyebrow: string;
  heroCaption: string;
  nav: readonly [string, string, string];
  evidenceTitle: string;
  evidenceBody: string;
  evidenceFootnote: string;
  items: Record<NanoBanana2ShowcaseId, GalleryItem>;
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
  compareGptLabel: string;
  compareGptAlt: string;
  compareBody: string;
  compareCta: string;
};

const sourceHrefs = [
  "https://blog.google/innovation-and-ai/technology/ai/nano-banana-2/",
  "https://deepmind.google/models/gemini-image/flash/",
  "https://storage.googleapis.com/deepmind-media/Model-Cards/Gemini-3-1-Flash-Image-Model-Card.pdf",
  "https://www.reddit.com/r/Bard/comments/1rea45x/nano_banana_2_is_real_gemini_31_flash_image_just/",
] as const;

const en: NanoBanana2PageCopy = {
  productName: "Nano Banana 2",
  eyebrow: "Google · Gemini 3.1 Flash Image",
  heroCaption: "Yuzu sparkling tea and cherry-red sneakers, both Nano Banana 2 runs.",
  nav: ["Products", "Banners", "Strips"],
  evidenceTitle: "Four jobs you can judge.",
  evidenceBody:
    "A product still, a beverage launch, a native 4:1 banner, and a native 1:4 strip. Not crops of one file.",
  evidenceFootnote:
    "Each still is a Berryon Nano Banana 2 run. The banner and strip were generated at those ratios.",
  items: {
    product: {
      title: "Cherry-red sneakers",
      body: "White laces, a pale studio ground, and a pair you can critique as a product still.",
      alt: "Nano Banana 2 product still of cherry-red sneakers with white laces on a pale studio ground",
    },
    beverage: {
      title: "Yuzu sparkling tea",
      body: "Can centered, fruit on the left, a soft room behind it. The launch still from the homepage comparison.",
      alt: "Nano Banana 2 still of a yuzu sparkling tea can with fruit in a soft interior",
    },
    banner: {
      title: "Synth desk banner",
      body: "Keys, cables, and warm desk light in a native 4:1 frame. Generated at banner ratio, not sliced from the yuzu still.",
      alt: "Nano Banana 2 native 4:1 banner of a synthesizer desk in warm light",
    },
    strip: {
      title: "Sculptural lamp strip",
      body: "One lamp, dark ground, a native 1:4 frame. Generated at strip ratio, not sliced from another still.",
      alt: "Nano Banana 2 native 1:4 strip of a sculptural lamp on a dark ground",
    },
  },
  overviewEyebrow: "THE SHORT ANSWER",
  overviewTitle: "One image. Native wide and tall ratios.",
  overviewBody:
    "Nano Banana 2 on Berryon is Gemini 3.1 Flash Image. Each request returns one image. The registered route includes the banner and strip ratios 4:1, 1:4, 8:1, and 1:8, plus common social crops.",
  overviewNote:
    "Nano Banana Pro is Gemini 3 Pro Image, for illustrated explainers and packaging text. This page is Flash. It does not remove backgrounds or run batches.",
  facts: [
    { label: "MODEL ID", title: "nano-banana-2", body: "The registered Berryon model id." },
    { label: "PROVIDER", title: "apimart", body: "This route is served through APIMart." },
    {
      label: "EACH REQUEST",
      title: "1 image",
      body: "The route returns one image. Run it again for another still.",
    },
    {
      label: "ASPECT RATIOS",
      title: "1:4 · 4:1 · 1:8 · 8:1",
      body: "Unusual ratios are registered alongside common social crops.",
    },
  ],
  tryEyebrow: "ONE CONTROLLED TRYOUT",
  tryTitle: "Describe a subject. Pick a style.",
  tryBody:
    "Keep your own idea. Hover a style to preview it, then generate. The selected look is applied to your prompt.",
  tryBoundary:
    "This page returns one image per request and lists the registered aspect ratios, including 1:4, 4:1, 1:8, and 8:1. The canvas route is the full workspace, separate from this tryout.",
  limitsEyebrow: "HUMAN REVIEW REQUIRED",
  limitsTitle: "Where a person still finishes the job.",
  limitsBody:
    "Treat output as a direction check whenever words, identity, or an exact frame matter.",
  limits: [
    {
      label: "OUTPUTS",
      title: "One image per request",
      body: "Repeat the request when you need another still. This route does not return a set.",
    },
    {
      label: "TEXT",
      title: "Proof every word",
      body: "Packaging and headline text can still fail. Rebuild final typography before delivery.",
    },
    {
      label: "BACKGROUND",
      title: "Not a background remover",
      body: "Background removal is a separate tool. It is not a Nano Banana 2 control.",
    },
    {
      label: "RATIOS",
      title: "Request the frame you need",
      body: "A 4:1 banner or 1:4 strip is its own generation. Do not treat a crop of another still as that ratio.",
    },
  ],
  sourcesEyebrow: "PRIMARY SOURCES",
  sourcesTitle: "Read the claims at their origin.",
  sourcesBody:
    "Model facts come from Google's launch note, the DeepMind model page, and the model card. Berryon stills are labelled as our own runs. The image below is GPT Image 2.",
  sources: [
    {
      href: sourceHrefs[0],
      title: "Nano Banana 2 launch article",
      meta: "Google · community name for Gemini 3.1 Flash Image",
    },
    {
      href: sourceHrefs[1],
      title: "Gemini 3.1 Flash Image model page",
      meta: "Google DeepMind · Flash image model",
    },
    {
      href: sourceHrefs[2],
      title: "Gemini 3.1 Flash Image model card",
      meta: "Google DeepMind · evaluation and safety context",
    },
    {
      href: sourceHrefs[3],
      title: "Community discussion",
      meta: "A rollout thread. Not a Berryon result.",
    },
  ],
  compareGptLabel: "GPT Image 2",
  compareGptAlt: "GPT Image 2 result for the same yuzu sparkling tea brief",
  compareBody:
    "This sibling still is GPT Image 2 from the same homepage brief. It is not another Nano Banana 2 run. The comparison page is a separate set of paired campaign stills.",
  compareCta: "GPT Image 2 vs Nano Banana 2",
};

const zh: NanoBanana2PageCopy = {
  productName: "香蕉2",
  eyebrow: "Google · Gemini 3.1 Flash Image",
  heroCaption: "柚子气泡茶和樱桃红球鞋，都是香蕉2的成片。",
  nav: ["商品", "条幅", "长条"],
  evidenceTitle: "四张可以直接判断的图。",
  evidenceBody:
    "一张商品静帧、一张饮料主视觉、一张原生 4:1 条幅、一张原生 1:4 长条。不是同一张图裁出来的。",
  evidenceFootnote: "每张图都是 Berryon 上的香蕉2成片。条幅和长条是按那个画幅生成的。",
  items: {
    product: {
      title: "樱桃红球鞋",
      body: "白鞋带、浅色影棚地面，一对可以直接当商品图来挑的球鞋。",
      alt: "香蕉2生成的樱桃红球鞋商品图，白鞋带，浅色影棚地面",
    },
    beverage: {
      title: "柚子气泡茶",
      body: "罐子居中，左侧是柚子，背景是柔和的室内。这张主视觉来自首页对比。",
      alt: "香蕉2生成的柚子气泡茶罐，左侧有柚子，背景是柔和的室内",
    },
    banner: {
      title: "合成器桌面条幅",
      body: "琴键、线材和暖色桌灯，原生 4:1。按条幅画幅生成，不是从柚子那张切出来的。",
      alt: "香蕉2按 4:1 生成的合成器桌面条幅，暖色灯光",
    },
    strip: {
      title: "雕塑灯长条",
      body: "一盏灯、深色地面，原生 1:4。按长条画幅生成，不是从另一张图切出来的。",
      alt: "香蕉2按 1:4 生成的雕塑灯长条，深色地面",
    },
  },
  overviewEyebrow: "先说结论",
  overviewTitle: "每次一张。宽条和长条是原生画幅。",
  overviewBody:
    "Berryon 上的香蕉2是 Gemini 3.1 Flash Image。每次请求返回一张图。登记画幅包含条幅和长条：4:1、1:4、8:1、1:8，以及常见社媒比例。",
  overviewNote:
    "Nano Banana Pro 是 Gemini 3 Pro Image，适合图解和包装文字。这一页是 Flash。不是去背景，也不是批量生成。",
  facts: [
    { label: "模型 ID", title: "nano-banana-2", body: "Berryon 登记的模型 ID。" },
    { label: "供应商", title: "apimart", body: "这条路由经由 APIMart。" },
    { label: "每次请求", title: "1 张图", body: "一次返回一张。还要一张就再请求一次。" },
    {
      label: "画幅",
      title: "1:4 · 4:1 · 1:8 · 8:1",
      body: "非常规画幅和常见社媒比例都已登记。",
    },
  ],
  tryEyebrow: "做一次受控尝试",
  tryTitle: "写下主题，选一种风格。",
  tryBody: "用你自己的想法。悬停风格看预览，再生成。所选风格会套用到你的提示词上。",
  tryBoundary:
    "这个页面每次返回一张图，并列出已登记的画幅，包括 1:4、4:1、1:8、8:1。画布是完整工作区，不是本页试用。",
  limitsEyebrow: "必须人工复核",
  limitsTitle: "人要从哪里接手。",
  limitsBody: "只要涉及文字、身份或精确画幅，就把结果当成方向确认。",
  limits: [
    {
      label: "输出",
      title: "每次一张",
      body: "需要另一张就再请求一次。这条路由不会一次返回一组。",
    },
    {
      label: "文字",
      title: "逐字校对",
      body: "包装和标题文字仍可能出错。交付前请重做最终排版。",
    },
    {
      label: "背景",
      title: "不是去背景",
      body: "去背景是单独的工具，不是香蕉2的能力。",
    },
    {
      label: "画幅",
      title: "需要什么画幅就按那个请求",
      body: "4:1 条幅或 1:4 长条是单独的一次生成。不要把另一张图的裁切当成那个画幅。",
    },
  ],
  sourcesEyebrow: "一手资料",
  sourcesTitle: "结论从哪里来，可以直接打开核对。",
  sourcesBody:
    "模型事实来自 Google 的发布说明、DeepMind 模型页和模型卡。Berryon 的成片单独标注。下面这张是 GPT Image 2。",
  sources: [
    {
      href: sourceHrefs[0],
      title: "Nano Banana 2 发布文章",
      meta: "Google · Gemini 3.1 Flash Image 的社区叫法",
    },
    {
      href: sourceHrefs[1],
      title: "Gemini 3.1 Flash Image 模型页",
      meta: "Google DeepMind · Flash 图像模型",
    },
    {
      href: sourceHrefs[2],
      title: "Gemini 3.1 Flash Image 模型卡",
      meta: "Google DeepMind · 评估与安全背景",
    },
    {
      href: sourceHrefs[3],
      title: "社区讨论",
      meta: "关于上线的讨论，不是 Berryon 的结果。",
    },
  ],
  compareGptLabel: "GPT Image 2",
  compareGptAlt: "同一条柚子气泡茶 brief 的 GPT Image 2 成片",
  compareBody:
    "旁边这张是同一条首页 brief 的 GPT Image 2，不是另一张香蕉2。对比页是另外一组并排成片，不是这两张。",
  compareCta: "GPT Image 2 vs 香蕉2",
};

const ja: NanoBanana2PageCopy = {
  productName: "Nano Banana 2",
  eyebrow: "Google · Gemini 3.1 Flash Image",
  heroCaption:
    "柚子スパークリングティーとチェリーレッドのスニーカー。どちらも Nano Banana 2 の出力です。",
  nav: ["商品", "バナー", "ストリップ"],
  evidenceTitle: "判断できる4つの仕事。",
  evidenceBody:
    "商品静物、飲料の発売ビジュアル、ネイティブな 4:1 バナー、ネイティブな 1:4 ストリップ。1枚の切り抜きではありません。",
  evidenceFootnote:
    "各画像は Berryon の Nano Banana 2 出力です。バナーとストリップはその比率で生成しています。",
  items: {
    product: {
      title: "チェリーレッドのスニーカー",
      body: "白い靴ひも、淡いスタジオの床。商品写真として批評できる一足。",
      alt: "淡いスタジオ床の上のチェリーレッドスニーカー。Nano Banana 2 の商品写真",
    },
    beverage: {
      title: "柚子スパークリングティー",
      body: "缶が中央、左に果実、背景は柔らかい室内。ホームページの比較で公開した発売ビジュアルです。",
      alt: "柔らかい室内に置いた柚子スパークリングティーの缶。Nano Banana 2 の出力",
    },
    banner: {
      title: "シンセデスクのバナー",
      body: "鍵盤、ケーブル、暖かいデスクライト。ネイティブな 4:1。柚子の画像から切ったものではありません。",
      alt: "暖かい光のシンセデスク。Nano Banana 2 が 4:1 で生成したバナー",
    },
    strip: {
      title: "彫刻的なランプのストリップ",
      body: "ランプひとつ、暗い床、ネイティブな 1:4。別の画像から切ったものではありません。",
      alt: "暗い床の彫刻的なランプ。Nano Banana 2 が 1:4 で生成したストリップ",
    },
  },
  overviewEyebrow: "先に結論",
  overviewTitle: "1枚ずつ。横長と縦長はネイティブ比率。",
  overviewBody:
    "Berryon の Nano Banana 2 は Gemini 3.1 Flash Image です。1リクエストにつき画像1枚。登録比率には 4:1、1:4、8:1、1:8 と、一般的な SNS 比率が含まれます。",
  overviewNote:
    "Nano Banana Pro は Gemini 3 Pro Image で、図解やパッケージ文字向けです。このページは Flash です。背景削除でも、バッチ生成でもありません。",
  facts: [
    { label: "モデル ID", title: "nano-banana-2", body: "Berryon に登録されたモデル ID。" },
    { label: "プロバイダ", title: "apimart", body: "このルートは APIMart 経由です。" },
    { label: "1リクエスト", title: "画像1枚", body: "1回につき1枚。別の画像は再リクエストです。" },
    {
      label: "アスペクト比",
      title: "1:4 · 4:1 · 1:8 · 8:1",
      body: "特殊比率と一般的な SNS 比率が登録されています。",
    },
  ],
  tryEyebrow: "管理された試行",
  tryTitle: "モチーフを書いて、スタイルを選ぶ。",
  tryBody:
    "自分のアイデアのまま。スタイルにカーソルを乗せてプレビューし、生成します。選んだ見た目がプロンプトにかかります。",
  tryBoundary:
    "このページは1リクエストにつき1枚を返し、登録済みの比率（1:4、4:1、1:8、8:1 を含む）を選べます。キャンバスは作業全体であり、この試行ではありません。",
  limitsEyebrow: "人の確認が必要",
  limitsTitle: "人が引き継ぐ場所。",
  limitsBody: "文字、本人性、正確な画角が重要なら、出力は方向確認として使ってください。",
  limits: [
    {
      label: "出力",
      title: "1リクエストにつき1枚",
      body: "別の画像が必要なら、もう一度リクエストします。セットは返りません。",
    },
    {
      label: "文字",
      title: "一語ずつ校正",
      body: "包装や見出しの文字は失敗することがあります。最終組版は作り直します。",
    },
    {
      label: "背景",
      title: "背景削除ではない",
      body: "背景削除は別のツールです。Nano Banana 2 の機能ではありません。",
    },
    {
      label: "比率",
      title: "必要な画角をそのまま依頼する",
      body: "4:1 バナーも 1:4 ストリップも、それぞれ別の生成です。別画像の切り抜きをその比率と扱わないでください。",
    },
  ],
  sourcesEyebrow: "一次資料",
  sourcesTitle: "主張の出典を直接確認できます。",
  sourcesBody:
    "モデルの事実は Google の発表、DeepMind のモデルページ、モデルカードに基づきます。Berryon の出力は自社実行として分けて表示します。下の画像は GPT Image 2 です。",
  sources: [
    {
      href: sourceHrefs[0],
      title: "Nano Banana 2 発表記事",
      meta: "Google · Gemini 3.1 Flash Image のコミュニティ名",
    },
    {
      href: sourceHrefs[1],
      title: "Gemini 3.1 Flash Image モデルページ",
      meta: "Google DeepMind · Flash 画像モデル",
    },
    {
      href: sourceHrefs[2],
      title: "Gemini 3.1 Flash Image モデルカード",
      meta: "Google DeepMind · 評価と安全性",
    },
    {
      href: sourceHrefs[3],
      title: "コミュニティの議論",
      meta: "公開についてのスレッド。Berryon の結果ではありません。",
    },
  ],
  compareGptLabel: "GPT Image 2",
  compareGptAlt: "同じ柚子スパークリングティーのブリーフによる GPT Image 2 の結果",
  compareBody:
    "隣の画像は同じホームページ用ブリーフの GPT Image 2 です。Nano Banana 2 の別出力ではありません。比較ページは別の対になったキャンペーン静止画です。",
  compareCta: "GPT Image 2 vs Nano Banana 2",
};

const ko: NanoBanana2PageCopy = {
  productName: "Nano Banana 2",
  eyebrow: "Google · Gemini 3.1 Flash Image",
  heroCaption: "유자 스파클링 티와 체리 레드 스니커즈. 둘 다 Nano Banana 2 결과입니다.",
  nav: ["제품", "배너", "스트립"],
  evidenceTitle: "판단할 수 있는 네 가지 작업.",
  evidenceBody:
    "제품 스틸, 음료 출시 비주얼, 네이티브 4:1 배너, 네이티브 1:4 스트립. 한 장을 잘라 늘린 것이 아닙니다.",
  evidenceFootnote:
    "각 이미지는 Berryon의 Nano Banana 2 결과입니다. 배너와 스트립은 그 화면비로 생성했습니다.",
  items: {
    product: {
      title: "체리 레드 스니커즈",
      body: "흰 끈, 옅은 스튜디오 바닥. 제품 사진으로 검수할 수 있는 한 켤레.",
      alt: "옅은 스튜디오 바닥 위의 체리 레드 스니커즈. Nano Banana 2 제품 사진",
    },
    beverage: {
      title: "유자 스파클링 티",
      body: "캔이 중앙, 왼쪽에 과일, 배경은 부드러운 실내. 홈 비교에 실린 출시 스틸입니다.",
      alt: "부드러운 실내의 유자 스파클링 티 캔. Nano Banana 2 결과",
    },
    banner: {
      title: "신시사이저 데스크 배너",
      body: "건반, 케이블, 따뜻한 책상 조명. 네이티브 4:1. 유자 스틸에서 잘라 낸 것이 아닙니다.",
      alt: "따뜻한 조명의 신시사이저 데스크. Nano Banana 2가 4:1로 생성한 배너",
    },
    strip: {
      title: "조형 램프 스트립",
      body: "램프 하나, 어두운 바닥, 네이티브 1:4. 다른 이미지에서 잘라 낸 것이 아닙니다.",
      alt: "어두운 바닥의 조형 램프. Nano Banana 2가 1:4로 생성한 스트립",
    },
  },
  overviewEyebrow: "먼저 결론",
  overviewTitle: "한 장씩. 가로와 세로는 네이티브 화면비.",
  overviewBody:
    "Berryon의 Nano Banana 2는 Gemini 3.1 Flash Image입니다. 요청당 이미지 한 장. 등록된 화면비에는 4:1, 1:4, 8:1, 1:8과 일반적인 소셜 비율이 있습니다.",
  overviewNote:
    "Nano Banana Pro는 Gemini 3 Pro Image이며 설명 그림과 패키지 글자에 맞습니다. 이 페이지는 Flash입니다. 배경 제거도, 배치 생성도 아닙니다.",
  facts: [
    { label: "모델 ID", title: "nano-banana-2", body: "Berryon에 등록된 모델 ID." },
    { label: "공급자", title: "apimart", body: "이 경로는 APIMart를 통합니다." },
    { label: "요청마다", title: "이미지 1장", body: "한 번에 한 장. 다른 스틸은 다시 요청합니다." },
    {
      label: "화면비",
      title: "1:4 · 4:1 · 1:8 · 8:1",
      body: "특수 화면비와 일반적인 소셜 비율이 등록되어 있습니다.",
    },
  ],
  tryEyebrow: "통제된 한 번의 시험",
  tryTitle: "주제를 적고, 스타일을 고르세요.",
  tryBody:
    "자신의 아이디어를 그대로 두세요. 스타일에 마우스를 올려 미리 본 뒤 생성합니다. 고른 느낌이 프롬프트에 적용됩니다.",
  tryBoundary:
    "이 페이지는 요청당 이미지 한 장을 반환하고, 1:4, 4:1, 1:8, 8:1을 포함한 등록 화면비를 고를 수 있습니다. 캔버스는 전체 작업 공간이며 이 시험이 아닙니다.",
  limitsEyebrow: "사람이 확인해야 함",
  limitsTitle: "사람이 이어받는 지점.",
  limitsBody: "글자, 정체성, 정확한 화면비가 중요하면 결과는 방향 확인입니다.",
  limits: [
    {
      label: "출력",
      title: "요청당 한 장",
      body: "다른 이미지가 필요하면 다시 요청하세요. 이 경로는 한 번에 여러 장을 반환하지 않습니다.",
    },
    {
      label: "글자",
      title: "한 글자씩 교정",
      body: "패키지와 헤드라인 글자는 여전히 실패할 수 있습니다. 최종 타이포그래피는 다시 만드세요.",
    },
    {
      label: "배경",
      title: "배경 제거가 아님",
      body: "배경 제거는 별도 도구입니다. Nano Banana 2의 기능이 아닙니다.",
    },
    {
      label: "화면비",
      title: "필요한 화면비로 요청",
      body: "4:1 배너와 1:4 스트립은 각각 별도의 생성입니다. 다른 스틸의 크롭을 그 화면비로 보지 마세요.",
    },
  ],
  sourcesEyebrow: "1차 자료",
  sourcesTitle: "주장의 출처를 직접 열 수 있습니다.",
  sourcesBody:
    "모델 사실은 Google 발표, DeepMind 모델 페이지, 모델 카드에서 옵니다. Berryon 결과는 자체 실행으로 구분합니다. 아래 이미지는 GPT Image 2입니다.",
  sources: [
    {
      href: sourceHrefs[0],
      title: "Nano Banana 2 발표 글",
      meta: "Google · Gemini 3.1 Flash Image의 커뮤니티 이름",
    },
    {
      href: sourceHrefs[1],
      title: "Gemini 3.1 Flash Image 모델 페이지",
      meta: "Google DeepMind · Flash 이미지 모델",
    },
    {
      href: sourceHrefs[2],
      title: "Gemini 3.1 Flash Image 모델 카드",
      meta: "Google DeepMind · 평가와 안전",
    },
    {
      href: sourceHrefs[3],
      title: "커뮤니티 논의",
      meta: "출시 스레드. Berryon 결과가 아닙니다.",
    },
  ],
  compareGptLabel: "GPT Image 2",
  compareGptAlt: "같은 유자 스파클링 티 브리프의 GPT Image 2 결과",
  compareBody:
    "옆 이미지는 같은 홈 브리프의 GPT Image 2입니다. 또 다른 Nano Banana 2 결과가 아닙니다. 비교 페이지는 따로 짝지은 캠페인 스틸입니다.",
  compareCta: "GPT Image 2 vs Nano Banana 2",
};

export const nanoBanana2PageCopy: Record<MarketingLocale, NanoBanana2PageCopy> = {
  en,
  "zh-CN": zh,
  ja,
  ko,
};
