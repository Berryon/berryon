import type { MarketingLocale } from "../../lib/i18n";
import { MARKETING_PRICES as PRICES } from "../../lib/marketing-price";
import type { Seedream5ProShowcaseId } from "../seedream-5-pro-assets";

type GalleryItem = {
  title: string;
  body: string;
  alt: string;
  strip: string;
};

type SourceLink = {
  title: string;
  meta: string;
  href: string;
};

type EditStep = {
  label: string;
  alt: string;
};

export type Seedream5ProPageCopy = {
  productName: string;
  eyebrow: string;
  heroCaption: string;
  proofCaption: string;
  nav: readonly [string, string, string, string];
  evidenceTitle: string;
  evidenceBody: string;
  items: Record<Seedream5ProShowcaseId, GalleryItem>;
  editSteps: readonly [EditStep, EditStep, EditStep];
  overviewEyebrow: string;
  overviewTitle: string;
  overviewBody: string;
  factLabels: {
    sizes: string;
    outputs: string;
    references: string;
    ratios: string;
  };
  oneImage: string;
  layerizeEyebrow: string;
  layerizeTitle: string;
  layerizeBody: string;
  layerizeCta: string;
  relatedTitle: string;
  related: readonly { href: string; label: string }[];
  tryEyebrow: string;
  tryTitle: string;
  tryBody: string;
  tryBoundary: string;
  faqTitle: string;
  sourcesEyebrow: string;
  sourcesTitle: string;
  sourcesBody: string;
  sources: readonly SourceLink[];
};

const sourceHrefs = [
  "https://seed.bytedance.com/en/seedream5_0_pro",
  "https://seed.bytedance.com/en/blog/beyond-generation-it-understands-design-introducing-seedream-5-0-pro",
] as const;

const en: Seedream5ProPageCopy = {
  productName: "Seedream 5.0 Pro",
  eyebrow: "ByteDance Seed",
  heroCaption: "Infographic, poster, portrait, and the edited room.",
  proofCaption: "Four Seedream 5.0 Pro runs",
  nav: ["Infographics", "Sketch edits", "Portraits", "Multilingual"],
  evidenceTitle: "Four runs, four subjects.",
  evidenceBody:
    "A coffee infographic, a festival poster, a street portrait, and a living-room edit. Not four crops of one file.",
  items: {
    infographic: {
      title: "From cherry to cup",
      strip: "Infographic",
      body: "Intent: eight panels, Harvest through Brewing, a Day 1–Day 30 line, and a Light-to-Dark roast scale. Check: the English on this run is spelled correctly. Still proof the next chart.",
      alt: "Seedream 5.0 Pro infographic titled FROM CHERRY TO CUP with eight numbered coffee panels, a Day 1 to Day 30 timeline, and a roast color scale",
    },
    edit: {
      title: "Marked living room",
      strip: "Sketch edit",
      body: "Intent: a brass arc lamp in the dashed box, mustard velvet on the circled sofa, then no red marks. Check that the window, rug, table, and vase stay.",
      alt: "Seedream 5.0 Pro edit of a living room with a brass arc floor lamp and a mustard velvet sofa",
    },
    portrait: {
      title: "Dawn street cook",
      strip: "Portrait",
      body: "Intent: an older cook making jianbing at dawn. Check pores, wrinkles, stubble, flour on the knuckles, and steam.",
      alt: "Seedream 5.0 Pro portrait of an older street cook making jianbing at dawn, with steam and a bare bulb",
    },
    poster: {
      title: "Night cinema festival",
      strip: "Multilingual poster",
      body: "Intent: 夜行电影节, ナイトシネマ祭, 야간 영화제, and NIGHT CINEMA FESTIVAL 2026, plus 10.24–10.27. The first attempt mixed Chinese characters into the Korean line. The prompt had to say Hangul only. Check every language line.",
      alt: "Seedream 5.0 Pro film festival poster with Chinese, Japanese, Korean, and English titles and the dates 10.24–10.27",
    },
  },
  editSteps: [
    {
      label: "Source",
      alt: "Seedream 5.0 Pro photograph of a pale living room, grey sofa, empty corner on the right",
    },
    {
      label: "Marked",
      alt: "The same living room with red marks: a dashed box reading floor lamp here, and a circle reading mustard velvet",
    },
    {
      label: "Edit",
      alt: "The living room after the edit: brass arc floor lamp, mustard velvet sofa, red marks removed",
    },
  ],
  overviewEyebrow: "ON BERRYON",
  overviewTitle: "One image. 1K or 2K. Up to 10 references.",
  overviewBody:
    "ByteDance names the model Seedream 5.0 Pro. This route does not return layers, and it does not look up facts for you.",
  factLabels: {
    sizes: "SIZES",
    outputs: "EACH REQUEST",
    references: "REFERENCES",
    ratios: "ASPECT RATIOS",
  },
  oneImage: "1 image",
  layerizeEyebrow: "LAYER SEPARATION",
  layerizeTitle: "Layers are a different pass.",
  layerizeBody:
    "ByteDance lists layer separation next to sketch guidance. The room above comes back as one image. Splitting that image into layers is a separate Berryon tool.",
  layerizeCta: "Open Seedream 5.0 Pro layer separation",
  relatedTitle: "Related models",
  related: [
    { href: "/seedream-4-5", label: "Seedream 4.5" },
    { href: "/seedream-5-lite", label: "Seedream 5 Lite" },
  ],
  tryEyebrow: "ON THIS PAGE",
  tryTitle: "Try one image",
  tryBody:
    "Describe a subject and pick a look. Upload a marked photo on the canvas when the change has to land in a specific place.",
  tryBoundary: `This tryout uses the registered ratios and 1K or 2K, one image per run. Sign in to generate. An image costs ${PRICES.seedream5Pro1K} at 1K and ${PRICES.seedream5Pro2K} at 2K.`,
  faqTitle: "Questions the pictures do not answer",
  sourcesEyebrow: "SOURCE",
  sourcesTitle: "Read the capability list at the source.",
  sourcesBody:
    "The four capabilities are ByteDance's. The stills are Berryon runs on the Seedream 5.0 Pro route the product uses.",
  sources: [
    {
      href: sourceHrefs[0],
      title: "Seedream 5.0 Pro",
      meta: "ByteDance Seed · infographics, editing, photography, multilingual text",
    },
    {
      href: sourceHrefs[1],
      title: "Introducing Seedream 5.0 Pro",
      meta: "ByteDance Seed · launch note",
    },
  ],
};

const zh: Seedream5ProPageCopy = {
  productName: "Seedream 5.0 Pro",
  eyebrow: "字节跳动 Seed",
  heroCaption: "信息图、海报、人像，以及改过的客厅。",
  proofCaption: "四张 Seedream 5.0 Pro 成片",
  nav: ["信息图", "草图编辑", "人像", "多语言"],
  evidenceTitle: "四次生成，四个题材。",
  evidenceBody: "咖啡信息图、电影节海报、街头人像、客厅改图。不是同一张图裁四次。",
  items: {
    infographic: {
      title: "从樱桃到杯子",
      strip: "信息图",
      body: "意图：八个面板，从采收到冲煮，Day 1 到 Day 30 的时间线，以及由浅到深的烘焙色阶。核对：这张图上的英文拼写是对的。下一张图表仍要校对。",
      alt: "Seedream 5.0 Pro 信息图，标题 FROM CHERRY TO CUP，八个编号面板，Day 1 到 Day 30 时间线，以及烘焙色阶",
    },
    edit: {
      title: "画了标记的客厅",
      strip: "草图编辑",
      body: "意图：虚线框里放一盏黄铜弧形落地灯，红圈里的沙发换成芥末黄丝绒，然后去掉所有红笔。核对窗户、地毯、桌子和花瓶是否还在。",
      alt: "Seedream 5.0 Pro 编辑后的客厅，角落是黄铜弧形落地灯，沙发是芥末黄丝绒",
    },
    portrait: {
      title: "黎明街头的摊主",
      strip: "人像",
      body: "意图：一位年长摊主在黎明摊位上摊煎饼。核对毛孔、皱纹、胡茬、指节上的面粉，以及热气。",
      alt: "Seedream 5.0 Pro 人像，黎明时分一位年长街头摊主在摊煎饼，有热气和一只裸灯泡",
    },
    poster: {
      title: "夜行电影节",
      strip: "多语言海报",
      body: "意图：夜行电影节、ナイトシネマ祭、야간 영화제、NIGHT CINEMA FESTIVAL 2026，以及日期 10.24–10.27。第一次生成把汉字混进了韩文行，提示词必须写明这一行只用谚文。每一行语言都要核对。",
      alt: "Seedream 5.0 Pro 电影节海报，含中文、日文、韩文和英文标题，日期 10.24–10.27",
    },
  },
  editSteps: [
    {
      label: "原图",
      alt: "Seedream 5.0 Pro 拍摄的浅色客厅，灰色沙发，右侧是空角落",
    },
    {
      label: "标注",
      alt: "同一间客厅加上红笔：虚线框写着 floor lamp here，圆圈写着 mustard velvet",
    },
    {
      label: "成片",
      alt: "编辑后的客厅：黄铜弧形落地灯，芥末黄丝绒沙发，红笔已去掉",
    },
  ],
  overviewEyebrow: "在 BERRYON",
  overviewTitle: "每次一张。1K 或 2K。最多 10 张参考图。",
  overviewBody: "字节跳动把这个模型叫做 Seedream 5.0 Pro。这条路由不返回图层，也不会替你查资料。",
  factLabels: {
    sizes: "尺寸",
    outputs: "每次请求",
    references: "参考图",
    ratios: "画幅",
  },
  oneImage: "1 张",
  layerizeEyebrow: "图层分离",
  layerizeTitle: "拆图层是另一步。",
  layerizeBody:
    "字节跳动把图层分离和草图引导写在一起。上面的客厅回来的是一张图。要把这张图拆成图层，用 Berryon 的独立工具。",
  layerizeCta: "打开 Seedream 5.0 Pro 图层分离",
  relatedTitle: "相关模型",
  related: [
    { href: "/seedream-4-5", label: "Seedream 4.5" },
    { href: "/seedream-5-lite", label: "Seedream 5 Lite" },
  ],
  tryEyebrow: "在本页",
  tryTitle: "试一张",
  tryBody: "写下主体，选一个样子。改动必须落在特定位置时，把标好的照片上传到画布。",
  tryBoundary: `本页试玩使用已登记的画幅，以及 1K 或 2K，每次一张。生成需要登录。1K 每张 ${PRICES.seedream5Pro1K}，2K 每张 ${PRICES.seedream5Pro2K}。`,
  faqTitle: "图里看不出来的几件事",
  sourcesEyebrow: "出处",
  sourcesTitle: "能力名单以官方页面为准。",
  sourcesBody: "这四项能力来自字节跳动。图片是 Berryon 用产品同一条 Seedream 5.0 Pro 路由生成的。",
  sources: [
    {
      href: sourceHrefs[0],
      title: "Seedream 5.0 Pro",
      meta: "字节跳动 Seed · 信息图、编辑、摄影、多语言文字",
    },
    {
      href: sourceHrefs[1],
      title: "Seedream 5.0 Pro 介绍",
      meta: "字节跳动 Seed · 发布说明",
    },
  ],
};

const ja: Seedream5ProPageCopy = {
  productName: "Seedream 5.0 Pro",
  eyebrow: "ByteDance Seed",
  heroCaption: "図解、ポスター、肖像、編集した部屋。",
  proofCaption: "Seedream 5.0 Pro の4枚",
  nav: ["図解", "スケッチ編集", "肖像", "多言語"],
  evidenceTitle: "4回の生成、4つの題材。",
  evidenceBody:
    "コーヒーの図解、映画祭ポスター、街の肖像、リビングの編集。1枚を4回切ったものではありません。",
  items: {
    infographic: {
      title: "チェリーからカップまで",
      strip: "図解",
      body: "意図：Harvest から Brewing までの8パネル、Day 1 から Day 30 の線、Light から Dark の焙煎スケール。確認：この英語の綴りは正しい。次の図は必ず校正する。",
      alt: "Seedream 5.0 Pro の図解。タイトル FROM CHERRY TO CUP、番号付き8パネル、Day 1 から Day 30、焙煎の色スケール",
    },
    edit: {
      title: "印を付けたリビング",
      strip: "スケッチ編集",
      body: "意図：破線の枠に真鍮のアーク灯、円の中のソファをマスタードのベルベットに、その後赤い印を消す。窓、ラグ、テーブル、花瓶が残っているか確認する。",
      alt: "Seedream 5.0 Pro で編集したリビング。真鍮のアークフロアランプとマスタードのベルベットソファ",
    },
    portrait: {
      title: "夜明けの屋台",
      strip: "肖像",
      body: "意図：夜明けにジャーンビンを焼く年配の店主。毛穴、しわ、無精ひげ、指の粉、湯気を確認する。",
      alt: "Seedream 5.0 Pro の肖像。夜明けにジャーンビンを焼く年配の屋台店主。湯気と裸電球",
    },
    poster: {
      title: "夜の映画祭",
      strip: "多言語ポスター",
      body: "意図：夜行电影节、ナイトシネマ祭、야간 영화제、NIGHT CINEMA FESTIVAL 2026、日付 10.24–10.27。最初の一枚は韓国語の行に漢字が混ざった。その行はハングルのみ、とプロンプトに書く必要があった。言語の行はすべて確認する。",
      alt: "Seedream 5.0 Pro の映画祭ポスター。中国語、日本語、韓国語、英語のタイトルと日付 10.24–10.27",
    },
  },
  editSteps: [
    {
      label: "元画像",
      alt: "Seedream 5.0 Pro の薄い色のリビング。灰色のソファ、右に空いた角",
    },
    {
      label: "注釈",
      alt: "同じリビングに赤い印。破線の枠に floor lamp here、円に mustard velvet",
    },
    {
      label: "編集後",
      alt: "編集後のリビング。真鍮のアーク灯、マスタードのベルベットソファ、赤い印は消えている",
    },
  ],
  overviewEyebrow: "BERRYON では",
  overviewTitle: "1回につき1枚。1K か 2K。参照画像は最大10枚。",
  overviewBody:
    "ByteDance の名称は Seedream 5.0 Pro です。このルートはレイヤーを返さず、事実も調べません。",
  factLabels: {
    sizes: "サイズ",
    outputs: "1回のリクエスト",
    references: "参照画像",
    ratios: "比率",
  },
  oneImage: "1枚",
  layerizeEyebrow: "レイヤー分離",
  layerizeTitle: "レイヤー分けは別の工程です。",
  layerizeBody:
    "ByteDance はレイヤー分離をスケッチ誘導と並べています。上の部屋は1枚の画像です。レイヤーに分けるには Berryon の別ツールを使います。",
  layerizeCta: "Seedream 5.0 Pro のレイヤー分離を開く",
  relatedTitle: "関連モデル",
  related: [
    { href: "/seedream-4-5", label: "Seedream 4.5" },
    { href: "/seedream-5-lite", label: "Seedream 5 Lite" },
  ],
  tryEyebrow: "このページで",
  tryTitle: "1枚試す",
  tryBody:
    "題材を書いて見た目を選ぶ。変更を特定の位置に置くときは、印を付けた写真をキャンバスに上げます。",
  tryBoundary: `この試用は登録済みの比率と 1K または 2K、1回につき1枚です。生成にはサインインが必要です。1K は 1 枚 ${PRICES.seedream5Pro1K}、2K は ${PRICES.seedream5Pro2K} です。`,
  faqTitle: "絵だけでは分からないこと",
  sourcesEyebrow: "出典",
  sourcesTitle: "能力の一覧は公式ページで。",
  sourcesBody:
    "4つの能力は ByteDance のものです。画像は製品と同じ Seedream 5.0 Pro ルートで Berryon が生成しました。",
  sources: [
    {
      href: sourceHrefs[0],
      title: "Seedream 5.0 Pro",
      meta: "ByteDance Seed · 図解、編集、写真、多言語テキスト",
    },
    {
      href: sourceHrefs[1],
      title: "Seedream 5.0 Pro の紹介",
      meta: "ByteDance Seed · 公開ノート",
    },
  ],
};

const ko: Seedream5ProPageCopy = {
  productName: "Seedream 5.0 Pro",
  eyebrow: "ByteDance Seed",
  heroCaption: "인포그래픽, 포스터, 초상, 그리고 고친 거실.",
  proofCaption: "Seedream 5.0 Pro 결과 네 장",
  nav: ["인포그래픽", "스케치 편집", "초상", "다국어"],
  evidenceTitle: "네 번의 생성, 네 가지 주제.",
  evidenceBody:
    "커피 인포그래픽, 영화제 포스터, 거리 초상, 거실 편집. 한 장을 네 번 자른 것이 아닙니다.",
  items: {
    infographic: {
      title: "체리에서 컵까지",
      strip: "인포그래픽",
      body: "의도: Harvest부터 Brewing까지 여덟 칸, Day 1에서 Day 30까지의 선, Light에서 Dark까지의 로스팅 색. 확인: 이 영문 철자는 맞다. 다음 도표도 교정한다.",
      alt: "Seedream 5.0 Pro 인포그래픽. 제목 FROM CHERRY TO CUP, 번호 패널 여덟 개, Day 1부터 Day 30, 로스팅 색 스케일",
    },
    edit: {
      title: "표시한 거실",
      strip: "스케치 편집",
      body: "의도: 점선 상자에 황동 아크 스탠드, 동그라미 친 소파를 머스터드 벨벳으로, 그다음 빨간 표시를 지운다. 창, 러그, 테이블, 꽃병이 남았는지 확인한다.",
      alt: "Seedream 5.0 Pro로 고친 거실. 황동 아크 플로어 램프와 머스터드 벨벳 소파",
    },
    portrait: {
      title: "새벽의 노점",
      strip: "초상",
      body: "의도: 새벽에 젠빙을 굽는 나이 든 상인. 모공, 주름, 수염, 손가락의 밀가루, 김을 확인한다.",
      alt: "Seedream 5.0 Pro 초상. 새벽에 젠빙을 굽는 나이 든 노점상. 김과 알전구",
    },
    poster: {
      title: "야간 영화제",
      strip: "다국어 포스터",
      body: "의도: 夜行电影节, ナイトシネマ祭, 야간 영화제, NIGHT CINEMA FESTIVAL 2026, 날짜 10.24–10.27. 첫 시도는 한국어 줄에 한자가 섞였다. 그 줄은 한글만 쓰라고 프롬프트에 적어야 했다. 언어 줄은 모두 확인한다.",
      alt: "Seedream 5.0 Pro 영화제 포스터. 중국어, 일본어, 한국어, 영어 제목과 날짜 10.24–10.27",
    },
  },
  editSteps: [
    {
      label: "원본",
      alt: "Seedream 5.0 Pro가 만든 옅은 거실. 회색 소파, 오른쪽은 빈 구석",
    },
    {
      label: "표시",
      alt: "같은 거실에 빨간 표시. 점선 상자에 floor lamp here, 동그라미에 mustard velvet",
    },
    {
      label: "편집",
      alt: "편집 후 거실. 황동 아크 램프, 머스터드 벨벳 소파, 빨간 표시는 없음",
    },
  ],
  overviewEyebrow: "BERRYON에서",
  overviewTitle: "요청당 한 장. 1K 또는 2K. 참조 이미지는 최대 10장.",
  overviewBody:
    "ByteDance의 이름은 Seedream 5.0 Pro입니다. 이 경로는 레이어를 돌려주지 않고, 사실을 찾아 주지도 않습니다.",
  factLabels: {
    sizes: "크기",
    outputs: "요청당",
    references: "참조 이미지",
    ratios: "화면 비율",
  },
  oneImage: "1장",
  layerizeEyebrow: "레이어 분리",
  layerizeTitle: "레이어 분리는 다른 단계입니다.",
  layerizeBody:
    "ByteDance는 레이어 분리를 스케치 안내와 함께 적습니다. 위 거실은 이미지 한 장입니다. 레이어로 나누려면 Berryon의 별도 도구를 씁니다.",
  layerizeCta: "Seedream 5.0 Pro 레이어 분리 열기",
  relatedTitle: "관련 모델",
  related: [
    { href: "/seedream-4-5", label: "Seedream 4.5" },
    { href: "/seedream-5-lite", label: "Seedream 5 Lite" },
  ],
  tryEyebrow: "이 페이지에서",
  tryTitle: "한 장 시험",
  tryBody:
    "주제를 적고 모습을 고릅니다. 특정 위치에 변화를 넣으려면 표시한 사진을 캔버스에 올립니다.",
  tryBoundary: `이 체험은 등록된 화면 비율과 1K 또는 2K, 요청당 한 장입니다. 생성하려면 로그인해야 합니다. 1K는 한 장에 ${PRICES.seedream5Pro1K}, 2K는 ${PRICES.seedream5Pro2K}입니다.`,
  faqTitle: "그림만으로는 알 수 없는 것",
  sourcesEyebrow: "출처",
  sourcesTitle: "능력 목록은 공식 페이지에서.",
  sourcesBody:
    "네 가지 능력은 ByteDance의 것입니다. 이미지는 제품과 같은 Seedream 5.0 Pro 경로로 Berryon이 만들었습니다.",
  sources: [
    {
      href: sourceHrefs[0],
      title: "Seedream 5.0 Pro",
      meta: "ByteDance Seed · 인포그래픽, 편집, 사진, 다국어 텍스트",
    },
    {
      href: sourceHrefs[1],
      title: "Seedream 5.0 Pro 소개",
      meta: "ByteDance Seed · 출시 노트",
    },
  ],
};

export const seedream5ProPageCopy: Record<MarketingLocale, Seedream5ProPageCopy> = {
  en,
  "zh-CN": zh,
  ja,
  ko,
};

export const seedream5ProSourceHrefs = sourceHrefs;
