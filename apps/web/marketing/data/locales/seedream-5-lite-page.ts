import type { MarketingLocale } from "../../lib/i18n";
import { MARKETING_PRICES as PRICES } from "../../lib/marketing-price";
import type { Seedream5LiteShowcaseId } from "../seedream-5-lite-assets";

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

export type Seedream5LitePageCopy = {
  productName: string;
  eyebrow: string;
  heroCaption: string;
  proofCaption: string;
  nav: readonly [string, string, string, string];
  evidenceTitle: string;
  evidenceBody: string;
  items: Record<Seedream5LiteShowcaseId, GalleryItem>;
  editSteps: readonly [EditStep, EditStep, EditStep];
  overviewEyebrow: string;
  overviewTitle: string;
  overviewBody: string;
  factLabels: {
    sizes: string;
    outputs: string;
    search: string;
    ratios: string;
  };
  outputValue: string;
  searchValue: string;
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
  "https://seed.bytedance.com/en/seedream5_0_lite",
  "https://seed.bytedance.com/en/blog/deeper-thinking-more-accurate-generation-introducing-seedream-5-0-lite",
] as const;

const en: Seedream5LitePageCopy = {
  productName: "Seedream 5.0 Lite",
  eyebrow: "ByteDance Seed",
  heroCaption: "Mind map, multilingual poster, portrait, and the edited desk.",
  proofCaption: "Four Seedream 5.0 Lite runs",
  nav: ["Layouts", "Multilingual", "Portraits", "Sketch edits"],
  evidenceTitle: "Four runs, four subjects.",
  evidenceBody:
    "A studio-opening mind map, a harbor design-week poster, a workshop portrait, and a desk edit. Not four crops of one file.",
  items: {
    mindmap: {
      title: "Studio opening week",
      strip: "Layout",
      body: "Intent: STUDIO OPENING WEEK with Space, Tools, and Guests, each with three leaves. Check: every English label on this run is spelled correctly. Still proof the next chart.",
      alt: "Seedream 5.0 Lite mind map titled STUDIO OPENING WEEK with Space, Tools, and Guests branches",
    },
    slide: {
      title: "Harbor design week",
      strip: "Multilingual poster",
      body: "Intent: 港湾设计周, ハーバーデザイン週, 항구 디자인 위크, and HARBOR DESIGN WEEK 2026, plus 11.06–11.09. The Korean line must be Hangul only. Check every language line.",
      alt: "Seedream 5.0 Lite harbor design-week poster with Chinese, Japanese, Korean, and English titles and the dates 11.06–11.09",
    },
    photo: {
      title: "Workshop mechanic",
      strip: "Portrait",
      body: "Intent: a woman repairing a bicycle in late afternoon light, oil on her fingers, a brass caliper in hand. Check pores, the scar, and the soft bicycle wheel behind her.",
      alt: "Seedream 5.0 Lite portrait of a woman in a navy apron repairing a bicycle with a brass caliper",
    },
    edit: {
      title: "Marked writing desk",
      strip: "Sketch edit",
      body: "Intent: a green glass desk lamp in the dashed box, indigo linen on the circled cushion, then no red marks. Check that the window, notebook, desk, and light stay.",
      alt: "Seedream 5.0 Lite edit of a pale oak desk with a green glass lamp and an indigo chair cushion",
    },
  },
  editSteps: [
    {
      label: "Source",
      alt: "Seedream 5.0 Lite photograph of a pale oak writing desk, grey notebook, empty left corner, cream chair cushion",
    },
    {
      label: "Marked",
      alt: "The same desk with red marks: a dashed box reading green lamp here, and a circle reading indigo cushion",
    },
    {
      label: "Edit",
      alt: "The desk after the edit: green glass lamp with brass stem, indigo cushion, red marks removed",
    },
  ],
  overviewEyebrow: "ON BERRYON",
  overviewTitle: "Up to 4 images. 2K or 3K. No live search.",
  overviewBody:
    "ByteDance names the model Seedream 5.0 Lite. This route returns up to four images at 2K or 3K. It does not return layers, and it does not search the web.",
  factLabels: {
    sizes: "SIZES",
    outputs: "EACH REQUEST",
    search: "WEB SEARCH",
    ratios: "ASPECT RATIOS",
  },
  outputValue: "Up to 4",
  searchValue: "Not available",
  layerizeEyebrow: "LAYER SEPARATION",
  layerizeTitle: "Layers stay on the Pro tool.",
  layerizeBody:
    "Lite does not separate layers. The desk edit above is one image. Splitting an image into layers is the Seedream 5.0 Pro tool.",
  layerizeCta: "Open Seedream 5.0 Pro layer separation",
  relatedTitle: "Related models",
  related: [
    { href: "/seedream-5-pro", label: "Seedream 5 Pro" },
    { href: "/seedream-4-5", label: "Seedream 4.5" },
  ],
  tryEyebrow: "ON THIS PAGE",
  tryTitle: "Try one image",
  tryBody:
    "Describe a layout, a photo, or a change. Upload a marked photo on the canvas when the change has to land in a specific place.",
  tryBoundary: `This tryout uses the registered ratios and returns one image at 2K or 3K. The route itself allows up to four. Sign in to generate. Each image costs ${PRICES.seedream5Lite}. Live web search is not available.`,
  faqTitle: "Questions the pictures do not answer",
  sourcesEyebrow: "SOURCE",
  sourcesTitle: "Read the capability list at the source.",
  sourcesBody:
    "The capabilities are ByteDance's. The stills are Berryon runs on the Seedream 5.0 Lite route the product uses. Live web search is not available on this route.",
  sources: [
    {
      href: sourceHrefs[0],
      title: "Seedream 5.0 Lite",
      meta: "ByteDance Seed · layouts, multilingual type, photos, marked edits",
    },
    {
      href: sourceHrefs[1],
      title: "Introducing Seedream 5.0 Lite",
      meta: "ByteDance Seed · launch note",
    },
  ],
};

const zh: Seedream5LitePageCopy = {
  productName: "Seedream 5.0 Lite",
  eyebrow: "字节跳动 Seed",
  heroCaption: "思维导图、多语言海报、人像，以及改过的书桌。",
  proofCaption: "四张 Seedream 5.0 Lite 成片",
  nav: ["版式", "多语言", "人像", "草图编辑"],
  evidenceTitle: "四次生成，四个题材。",
  evidenceBody: "工作室开业思维导图、港湾设计周海报、车间人像、书桌改图。不是同一张图裁四次。",
  items: {
    mindmap: {
      title: "工作室开业周",
      strip: "版式",
      body: "意图：标题 STUDIO OPENING WEEK，分支 Space、Tools、Guests，各有三片叶子。核对：这张图上的英文拼写是对的。下一张图表仍要校对。",
      alt: "Seedream 5.0 Lite 思维导图，标题 STUDIO OPENING WEEK，分支为 Space、Tools、Guests",
    },
    slide: {
      title: "港湾设计周",
      strip: "多语言海报",
      body: "意图：港湾设计周、ハーバーデザイン週、항구 디자인 위크、HARBOR DESIGN WEEK 2026，以及日期 11.06–11.09。韩文行必须只用谚文。每一行语言都要核对。",
      alt: "Seedream 5.0 Lite 港湾设计周海报，含中文、日文、韩文和英文标题，日期 11.06–11.09",
    },
    photo: {
      title: "车间里的修车人",
      strip: "人像",
      body: "意图：一位女性在傍晚车间修自行车，指上有油，手里拿着黄铜卡尺。核对毛孔、伤疤，以及背景里虚化的车轮。",
      alt: "Seedream 5.0 Lite 人像，穿海军蓝围裙的女性用黄铜卡尺修理自行车",
    },
    edit: {
      title: "画了标记的书桌",
      strip: "草图编辑",
      body: "意图：虚线框里放一盏绿色玻璃台灯，红圈里的椅垫换成靛蓝亚麻，然后去掉所有红笔。核对窗户、笔记本、书桌和光线是否还在。",
      alt: "Seedream 5.0 Lite 编辑后的浅色橡木书桌，角落是绿色玻璃台灯，椅垫是靛蓝色",
    },
  },
  editSteps: [
    {
      label: "原图",
      alt: "Seedream 5.0 Lite 拍摄的浅色橡木书桌，灰色笔记本，左侧空角，奶油色椅垫",
    },
    {
      label: "标注",
      alt: "同一张书桌加上红笔：虚线框写着 green lamp here，圆圈写着 indigo cushion",
    },
    {
      label: "成片",
      alt: "编辑后的书桌：绿色玻璃台灯配黄铜杆，靛蓝椅垫，红笔已去掉",
    },
  ],
  overviewEyebrow: "在 BERRYON",
  overviewTitle: "每次最多 4 张。2K 或 3K。不联网检索。",
  overviewBody:
    "字节跳动把这个模型叫做 Seedream 5.0 Lite。这条路由每次最多四张，可选 2K 或 3K。它不返回图层，也不会联网检索。",
  factLabels: {
    sizes: "尺寸",
    outputs: "每次请求",
    search: "联网检索",
    ratios: "画幅",
  },
  outputValue: "最多 4 张",
  searchValue: "不提供",
  layerizeEyebrow: "图层分离",
  layerizeTitle: "拆图层在 Pro 的工具里。",
  layerizeBody:
    "Lite 不做图层分离。上面的书桌编辑回来的是一张图。要把图拆成图层，用 Seedream 5.0 Pro 的工具。",
  layerizeCta: "打开 Seedream 5.0 Pro 图层分离",
  relatedTitle: "相关模型",
  related: [
    { href: "/seedream-5-pro", label: "Seedream 5 Pro" },
    { href: "/seedream-4-5", label: "Seedream 4.5" },
  ],
  tryEyebrow: "在本页",
  tryTitle: "试一张",
  tryBody: "写下版式、照片或一处改动。改动必须落在特定位置时，把标好的照片上传到画布。",
  tryBoundary: `本页试玩使用已登记的画幅，返回一张 2K 或 3K 的图。路由本身每次最多四张。生成需要登录。每张 ${PRICES.seedream5Lite}。这里不提供实时联网检索。`,
  faqTitle: "图里看不出来的几件事",
  sourcesEyebrow: "出处",
  sourcesTitle: "能力名单以官方页面为准。",
  sourcesBody:
    "能力名单来自字节跳动。图片是 Berryon 用产品同一条 Seedream 5.0 Lite 路由生成的。这条路由不提供联网检索。",
  sources: [
    {
      href: sourceHrefs[0],
      title: "Seedream 5.0 Lite",
      meta: "字节跳动 Seed · 版式、多语言文字、照片、标注编辑",
    },
    {
      href: sourceHrefs[1],
      title: "Seedream 5.0 Lite 介绍",
      meta: "字节跳动 Seed · 发布说明",
    },
  ],
};

const ja: Seedream5LitePageCopy = {
  productName: "Seedream 5.0 Lite",
  eyebrow: "ByteDance Seed",
  heroCaption: "マインドマップ、多言語ポスター、肖像、編集した机。",
  proofCaption: "Seedream 5.0 Lite の生成 4 点",
  nav: ["レイアウト", "多言語", "肖像", "スケッチ編集"],
  evidenceTitle: "4 回の生成、題材は 4 つ。",
  evidenceBody:
    "スタジオ開業のマインドマップ、ハーバーデザイン週のポスター、工房の肖像、机の編集。同じファイルを4つに切ったものではありません。",
  items: {
    mindmap: {
      title: "スタジオ開業週",
      strip: "レイアウト",
      body: "意図：タイトル STUDIO OPENING WEEK。Space、Tools、Guests の各枝に3つの葉。確認：この英語ラベルは正しい。次の図も校正する。",
      alt: "Seedream 5.0 Lite のマインドマップ。タイトル STUDIO OPENING WEEK。Space、Tools、Guests",
    },
    slide: {
      title: "ハーバーデザイン週",
      strip: "多言語ポスター",
      body: "意図：港湾设计周、ハーバーデザイン週、항구 디자인 위크、HARBOR DESIGN WEEK 2026、日付 11.06–11.09。韓国語の行はハングルのみ。すべての行を確認する。",
      alt: "Seedream 5.0 Lite のハーバーデザイン週ポスター。中国語、日本語、韓国語、英語のタイトルと日付 11.06–11.09",
    },
    photo: {
      title: "工房の整備士",
      strip: "肖像",
      body: "意図：午後の光の中で自転車を直す女性。指に油、真鍮のノギス。毛穴、傷、背景の柔らかい車輪を確認する。",
      alt: "Seedream 5.0 Lite の肖像。紺のエプロンの女性が真鍮のノギスで自転車を直している",
    },
    edit: {
      title: "印を付けた机",
      strip: "スケッチ編集",
      body: "意図：破線枠に緑ガラスのデスクランプ、丸の中のクッションを藍のリネンに、それから赤い印を消す。窓、ノート、机、光が残るか確認する。",
      alt: "Seedream 5.0 Lite で編集したオークの机。緑ガラスのランプと藍のクッション",
    },
  },
  editSteps: [
    {
      label: "元画像",
      alt: "Seedream 5.0 Lite の淡いオークの机。灰色のノート、左の空き、クリーム色のクッション",
    },
    {
      label: "注釈",
      alt: "同じ机に赤い印。破線枠に green lamp here、円に indigo cushion",
    },
    {
      label: "編集後",
      alt: "編集後の机。緑ガラスのランプ、藍のクッション、赤い印は消えている",
    },
  ],
  overviewEyebrow: "BERRYON では",
  overviewTitle: "1回につき最大4枚。2K か 3K。ウェブ検索はなし。",
  overviewBody:
    "ByteDance の名称は Seedream 5.0 Lite です。このルートは 2K または 3K で、1回につき最大4枚です。レイヤーは返さず、ウェブも検索しません。",
  factLabels: {
    sizes: "サイズ",
    outputs: "1回のリクエスト",
    search: "ウェブ検索",
    ratios: "比率",
  },
  outputValue: "最大4枚",
  searchValue: "使えない",
  layerizeEyebrow: "レイヤー分離",
  layerizeTitle: "レイヤー分けは Pro のツールです。",
  layerizeBody:
    "Lite はレイヤーを分けません。上の机の編集は1枚の画像です。分けるときは Seedream 5.0 Pro のツールを使います。",
  layerizeCta: "Seedream 5.0 Pro のレイヤー分離を開く",
  relatedTitle: "関連モデル",
  related: [
    { href: "/seedream-5-pro", label: "Seedream 5 Pro" },
    { href: "/seedream-4-5", label: "Seedream 4.5" },
  ],
  tryEyebrow: "このページで",
  tryTitle: "1枚試す",
  tryBody:
    "レイアウト、写真、変更を書く。変更を特定の位置に置くときは、印を付けた写真をキャンバスに上げます。",
  tryBoundary: `この試用は登録済みの比率で、2K または 3K の画像を1枚返します。ルート自体は最大4枚です。生成にはサインインが必要です。1枚あたり ${PRICES.seedream5Lite} です。リアルタイムのウェブ検索は使えません。`,
  faqTitle: "絵だけでは分からないこと",
  sourcesEyebrow: "出典",
  sourcesTitle: "能力の一覧は公式ページで。",
  sourcesBody:
    "能力は ByteDance のものです。静止画は Berryon が製品と同じ Seedream 5.0 Lite ルートで生成したものです。このルートではウェブ検索は使えません。",
  sources: [
    {
      href: sourceHrefs[0],
      title: "Seedream 5.0 Lite",
      meta: "ByteDance Seed · レイアウト、多言語テキスト、写真、注釈編集",
    },
    {
      href: sourceHrefs[1],
      title: "Seedream 5.0 Lite の紹介",
      meta: "ByteDance Seed · 公開ノート",
    },
  ],
};

const ko: Seedream5LitePageCopy = {
  productName: "Seedream 5.0 Lite",
  eyebrow: "ByteDance Seed",
  heroCaption: "마인드맵, 다국어 포스터, 초상, 그리고 고친 책상.",
  proofCaption: "Seedream 5.0 Lite 결과 네 장",
  nav: ["레이아웃", "다국어", "초상", "스케치 편집"],
  evidenceTitle: "네 번 생성, 주제 네 가지.",
  evidenceBody:
    "스튜디오 오픈 마인드맵, 항구 디자인 위크 포스터, 작업실 초상, 책상 편집. 한 장을 네 번 자른 것이 아닙니다.",
  items: {
    mindmap: {
      title: "스튜디오 오픈 주간",
      strip: "레이아웃",
      body: "의도: 제목 STUDIO OPENING WEEK. Space, Tools, Guests 가지마다 잎 세 개. 확인: 이 영어 라벨은 맞다. 다음 도표도 교정한다.",
      alt: "Seedream 5.0 Lite 마인드맵. 제목 STUDIO OPENING WEEK. Space, Tools, Guests",
    },
    slide: {
      title: "항구 디자인 위크",
      strip: "다국어 포스터",
      body: "의도: 港湾设计周, ハーバーデザイン週, 항구 디자인 위크, HARBOR DESIGN WEEK 2026, 날짜 11.06–11.09. 한국어 줄은 한글만. 모든 줄을 확인한다.",
      alt: "Seedream 5.0 Lite 항구 디자인 위크 포스터. 중국어, 일본어, 한국어, 영어 제목과 날짜 11.06–11.09",
    },
    photo: {
      title: "작업실 정비공",
      strip: "초상",
      body: "의도: 오후 빛 속에서 자전거를 고치는 여성. 손가락에 기름, 황동 캘리퍼스. 모공, 흉터, 뒤의 부드러운 바퀴를 확인한다.",
      alt: "Seedream 5.0 Lite 초상. 남색 앞치마를 입은 여성이 황동 캘리퍼스로 자전거를 고친다",
    },
    edit: {
      title: "표시한 책상",
      strip: "스케치 편집",
      body: "의도: 점선 상자에 녹색 유리 책상 램프, 동그라미 안 방석을 쪽빛 린넨으로, 그다음 빨간 표시를 지운다. 창, 노트, 책상, 빛이 남는지 확인한다.",
      alt: "Seedream 5.0 Lite로 고친 옅은 오크 책상. 녹색 유리 램프와 쪽빛 방석",
    },
  },
  editSteps: [
    {
      label: "원본",
      alt: "Seedream 5.0 Lite 사진. 옅은 오크 책상, 회색 노트, 왼쪽 빈 모서리, 크림색 방석",
    },
    {
      label: "표시",
      alt: "같은 책상에 빨간 표시. 점선 상자에 green lamp here, 동그라미에 indigo cushion",
    },
    {
      label: "편집",
      alt: "편집 후 책상. 녹색 유리 램프, 쪽빛 방석, 빨간 표시는 사라짐",
    },
  ],
  overviewEyebrow: "BERRYON에서",
  overviewTitle: "요청당 최대 4장. 2K 또는 3K. 웹 검색 없음.",
  overviewBody:
    "ByteDance의 이름은 Seedream 5.0 Lite입니다. 이 경로는 2K 또는 3K로 요청당 최대 네 장입니다. 레이어를 돌려주지 않고, 웹을 검색하지도 않습니다.",
  factLabels: {
    sizes: "크기",
    outputs: "요청당",
    search: "웹 검색",
    ratios: "화면 비율",
  },
  outputValue: "최대 4장",
  searchValue: "없음",
  layerizeEyebrow: "레이어 분리",
  layerizeTitle: "레이어 분리는 Pro 도구에 있습니다.",
  layerizeBody:
    "Lite는 레이어를 나누지 않습니다. 위 책상 편집은 이미지 한 장입니다. 나누려면 Seedream 5.0 Pro 도구를 씁니다.",
  layerizeCta: "Seedream 5.0 Pro 레이어 분리 열기",
  relatedTitle: "관련 모델",
  related: [
    { href: "/seedream-5-pro", label: "Seedream 5 Pro" },
    { href: "/seedream-4-5", label: "Seedream 4.5" },
  ],
  tryEyebrow: "이 페이지에서",
  tryTitle: "한 장 시험",
  tryBody:
    "레이아웃, 사진, 변화를 적습니다. 특정 위치에 변화를 넣으려면 표시한 사진을 캔버스에 올립니다.",
  tryBoundary: `이 체험은 등록된 화면 비율로 2K 또는 3K 이미지 한 장을 돌려줍니다. 경로 자체는 최대 네 장입니다. 생성하려면 로그인해야 합니다. 한 장에 ${PRICES.seedream5Lite}입니다. 실시간 웹 검색은 없습니다.`,
  faqTitle: "그림만으로는 알 수 없는 것",
  sourcesEyebrow: "출처",
  sourcesTitle: "능력 목록은 공식 페이지에서.",
  sourcesBody:
    "능력은 ByteDance의 것입니다. 스틸은 Berryon이 제품과 같은 Seedream 5.0 Lite 경로로 만든 결과입니다. 이 경로에서는 웹 검색을 쓸 수 없습니다.",
  sources: [
    {
      href: sourceHrefs[0],
      title: "Seedream 5.0 Lite",
      meta: "ByteDance Seed · 레이아웃, 다국어 텍스트, 사진, 표시 편집",
    },
    {
      href: sourceHrefs[1],
      title: "Seedream 5.0 Lite 소개",
      meta: "ByteDance Seed · 출시 노트",
    },
  ],
};

export const seedream5LitePageCopy: Record<MarketingLocale, Seedream5LitePageCopy> = {
  en,
  "zh-CN": zh,
  ja,
  ko,
};

export const seedream5LiteSourceHrefs = sourceHrefs;
