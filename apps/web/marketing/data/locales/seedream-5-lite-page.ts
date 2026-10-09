import type { MarketingLocale } from "../../lib/i18n";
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
  officialLabel: string;
  nav: readonly [string, string, string, string];
  evidenceTitle: string;
  evidenceBody: string;
  items: Record<Seedream5LiteShowcaseId, GalleryItem>;
  editSteps: readonly [EditStep, EditStep];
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
  heroCaption: "Mind map, slide, cathedral, and a marked edit.",
  proofCaption: "ByteDance official examples",
  officialLabel: "ByteDance official example",
  nav: ["Layouts", "Slides", "Photos", "Sketch edits"],
  evidenceTitle: "Four official examples, four subjects.",
  evidenceBody:
    "A kitchen-helper mind map, a year-in-review slide, a cathedral photograph, and a sticker edit. ByteDance published these stills. They are not Berryon runs.",
  items: {
    mindmap: {
      title: "Kitchen helper",
      strip: "Layout",
      body: "Official example: Cleaning, Cooking, and Storage, with English lines such as Powerful Suction and Adjustable Speed. Proof the next chart. Berryon does not look the facts up.",
      alt: "ByteDance official example: Seedream 5.0 Lite mind map titled Kitchen Helper, with Cleaning, Cooking, and Storage branches",
    },
    slide: {
      title: "Work review slide",
      strip: "Slide",
      body: "Official example: a tall WORK REVIEW slide with numbered notes. The type here is English. For Chinese, Japanese, or Korean, name the script. A Korean line should be Hangul only.",
      alt: "ByteDance official example: hand-drawn WORK REVIEW slide from the Seedream 5.0 Lite product page",
    },
    photo: {
      title: "Cathedral light",
      strip: "Photo",
      body: "Official example: a photoreal cathedral, stone interior beside a sunlit facade. No label to proof.",
      alt: "ByteDance official example: photoreal cathedral interior and sunlit facade from Seedream 5.0 Lite",
    },
    edit: {
      title: "Marked phone photo",
      strip: "Sketch edit",
      body: "Official example: colored boxes and circles on a phone photo become a bunny sticker, hearts, white curves, and yellow stars. The phone and the hand stay.",
      alt: "ByteDance official example: phone photo edited with a pink bunny sticker, hearts, and yellow stars",
    },
  },
  editSteps: [
    {
      label: "Marked",
      alt: "ByteDance official example: a hand holding a phone, with green, red, and pink marks already on the screen",
    },
    {
      label: "Edit",
      alt: "ByteDance official example: the same phone photo after the edit, with a bunny sticker, hearts, white curves, and yellow stars",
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
    "Lite does not separate layers. The sticker edit above is one image. Splitting an image into layers is the Seedream 5.0 Pro tool.",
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
  tryBoundary:
    "This tryout uses the registered ratios and returns one image at 2K or 3K. The route itself allows up to four. Sign in to generate. Each run uses credits. Live web search is not available.",
  faqTitle: "Questions the pictures do not answer",
  sourcesEyebrow: "SOURCE",
  sourcesTitle: "Read the stills at the source.",
  sourcesBody:
    "These stills are ByteDance official examples from the Seedream 5.0 Lite pages. Berryon did not generate them. Live web search on the official model is not available on this route.",
  sources: [
    {
      href: sourceHrefs[0],
      title: "Seedream 5.0 Lite",
      meta: "ByteDance Seed · layouts, slides, photos, marked edits",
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
  heroCaption: "思维导图、幻灯片、教堂，以及一次标注编辑。",
  proofCaption: "官方示例",
  officialLabel: "官方示例",
  nav: ["版式", "幻灯片", "照片", "草图编辑"],
  evidenceTitle: "四张官方示例，四个题材。",
  evidenceBody:
    "厨房帮手思维导图、年度回顾幻灯片、教堂照片、贴纸编辑。这些图由字节跳动发布，不是 Berryon 的生成结果。",
  items: {
    mindmap: {
      title: "厨房帮手",
      strip: "版式",
      body: "官方示例：清洁、烹饪、收纳三个分支，英文行包括 Powerful Suction 和 Adjustable Speed。下一张图表仍要校对。Berryon 不会替你查资料。",
      alt: "官方示例：Seedream 5.0 Lite 思维导图，标题 Kitchen Helper，分支为 Cleaning、Cooking、Storage",
    },
    slide: {
      title: "年度回顾幻灯片",
      strip: "幻灯片",
      body: "官方示例：一张竖向的 WORK REVIEW 幻灯片，带编号笔记。这张图上的文字是英文。要中文、日文或韩文时，写明文字种类。韩文行只用谚文。",
      alt: "官方示例：Seedream 5.0 Lite 产品页上的手绘 WORK REVIEW 幻灯片",
    },
    photo: {
      title: "教堂的光",
      strip: "照片",
      body: "官方示例：一张写实教堂照片，石砌内景挨着被阳光照亮的立面。没有需要校对的标签。",
      alt: "官方示例：Seedream 5.0 Lite 的写实教堂，内景与阳光下的立面",
    },
    edit: {
      title: "标了记号的手机照片",
      strip: "草图编辑",
      body: "官方示例：手机照片上的色块和圆圈，变成兔子贴纸、爱心、白色曲线和黄色星星。手机和手还在。",
      alt: "官方示例：编辑后的手机照片，有粉色兔子贴纸、爱心和黄色星星",
    },
  },
  editSteps: [
    {
      label: "标注",
      alt: "官方示例：一只手拿着手机，屏幕上已经有绿色、红色和粉色标记",
    },
    {
      label: "成片",
      alt: "官方示例：同一张手机照片编辑之后，有兔子贴纸、爱心、白色曲线和黄色星星",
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
    "Lite 不做图层分离。上面的贴纸编辑回来的是一张图。要把图拆成图层，用 Seedream 5.0 Pro 的工具。",
  layerizeCta: "打开 Seedream 5.0 Pro 图层分离",
  relatedTitle: "相关模型",
  related: [
    { href: "/seedream-5-pro", label: "Seedream 5 Pro" },
    { href: "/seedream-4-5", label: "Seedream 4.5" },
  ],
  tryEyebrow: "在本页",
  tryTitle: "试一张",
  tryBody: "写下版式、照片或一处改动。改动必须落在特定位置时，把标好的照片上传到画布。",
  tryBoundary:
    "本页试玩使用已登记的画幅，返回一张 2K 或 3K 的图。路由本身每次最多四张。生成需要登录。每次生成消耗积分。这里不提供实时联网检索。",
  faqTitle: "图里看不出来的几件事",
  sourcesEyebrow: "出处",
  sourcesTitle: "到官方页面看原图。",
  sourcesBody:
    "这些图是 Seedream 5.0 Lite 官方页面上的官方示例。Berryon 没有生成它们。官方模型的联网检索在这条路由上不可用。",
  sources: [
    {
      href: sourceHrefs[0],
      title: "Seedream 5.0 Lite",
      meta: "字节跳动 Seed · 版式、幻灯片、照片、标注编辑",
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
  heroCaption: "マインドマップ、スライド、聖堂、印を付けた編集。",
  proofCaption: "ByteDance 公式例",
  officialLabel: "ByteDance 公式例",
  nav: ["レイアウト", "スライド", "写真", "スケッチ編集"],
  evidenceTitle: "公式例 4 点、題材は 4 つ。",
  evidenceBody:
    "キッチンのマインドマップ、年間レビューのスライド、聖堂の写真、ステッカー編集。ByteDance が公開した静止画です。Berryon の生成ではありません。",
  items: {
    mindmap: {
      title: "キッチンヘルパー",
      strip: "レイアウト",
      body: "公式例：Cleaning、Cooking、Storage。英語の行に Powerful Suction と Adjustable Speed。次の図は校正する。Berryon は事実を調べない。",
      alt: "ByteDance 公式例：Seedream 5.0 Lite のマインドマップ。タイトル Kitchen Helper。Cleaning、Cooking、Storage",
    },
    slide: {
      title: "振り返りのスライド",
      strip: "スライド",
      body: "公式例：番号付きメモのある縦長の WORK REVIEW スライド。この文字は英語。中国語、日本語、韓国語は文字種を指定する。韓国語の行はハングルのみ。",
      alt: "ByteDance 公式例：Seedream 5.0 Lite 製品ページの手描き WORK REVIEW スライド",
    },
    photo: {
      title: "聖堂の光",
      strip: "写真",
      body: "公式例：石の内陣と日の当たるファサードを並べた、写真のような聖堂。校正するラベルはない。",
      alt: "ByteDance 公式例：Seedream 5.0 Lite の写真のような聖堂。内陣と日の当たるファサード",
    },
    edit: {
      title: "印を付けたスマホ写真",
      strip: "スケッチ編集",
      body: "公式例：色面と円が、うさぎのステッカー、ハート、白い曲線、黄色い星になる。スマホと手は残る。",
      alt: "ByteDance 公式例：ピンクのうさぎステッカー、ハート、黄色い星が入った編集後のスマホ写真",
    },
  },
  editSteps: [
    {
      label: "注釈",
      alt: "ByteDance 公式例：スマホを持つ手。画面には緑、赤、ピンクの印がすでにある",
    },
    {
      label: "編集後",
      alt: "ByteDance 公式例：編集後の同じ写真。うさぎのステッカー、ハート、白い曲線、黄色い星",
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
    "Lite はレイヤーを分けません。上のステッカー編集は1枚の画像です。分けるときは Seedream 5.0 Pro のツールを使います。",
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
  tryBoundary:
    "この試用は登録済みの比率で、2K または 3K の画像を1枚返します。ルート自体は最大4枚です。生成にはサインインが必要です。1回ごとにクレジットを使います。リアルタイムのウェブ検索は使えません。",
  faqTitle: "絵だけでは分からないこと",
  sourcesEyebrow: "出典",
  sourcesTitle: "静止画は公式ページで。",
  sourcesBody:
    "これらの静止画は Seedream 5.0 Lite のページにある ByteDance 公式例です。Berryon は生成していません。公式モデルのウェブ検索は、このルートでは使えません。",
  sources: [
    {
      href: sourceHrefs[0],
      title: "Seedream 5.0 Lite",
      meta: "ByteDance Seed · レイアウト、スライド、写真、注釈編集",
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
  heroCaption: "마인드맵, 슬라이드, 성당, 그리고 표시 편집.",
  proofCaption: "ByteDance 공식 예시",
  officialLabel: "ByteDance 공식 예시",
  nav: ["레이아웃", "슬라이드", "사진", "스케치 편집"],
  evidenceTitle: "공식 예시 네 장, 주제 네 가지.",
  evidenceBody:
    "주방 도우미 마인드맵, 한 해 돌아보기 슬라이드, 성당 사진, 스티커 편집. ByteDance가 공개한 스틸입니다. Berryon 생성 결과가 아닙니다.",
  items: {
    mindmap: {
      title: "주방 도우미",
      strip: "레이아웃",
      body: "공식 예시: Cleaning, Cooking, Storage. 영어 줄에 Powerful Suction, Adjustable Speed. 다음 도표도 교정한다. Berryon은 사실을 찾지 않는다.",
      alt: "ByteDance 공식 예시: Seedream 5.0 Lite 마인드맵. 제목 Kitchen Helper. Cleaning, Cooking, Storage",
    },
    slide: {
      title: "돌아보기 슬라이드",
      strip: "슬라이드",
      body: "공식 예시: 번호 메모가 있는 세로 WORK REVIEW 슬라이드. 여기 글자는 영어다. 중국어, 일본어, 한국어는 문자를 지정한다. 한국어 줄은 한글만.",
      alt: "ByteDance 공식 예시: Seedream 5.0 Lite 제품 페이지의 손그림 WORK REVIEW 슬라이드",
    },
    photo: {
      title: "성당의 빛",
      strip: "사진",
      body: "공식 예시: 돌 내부와 햇빛 받는 파사드를 나란히 둔 사실적인 성당. 교정할 라벨은 없다.",
      alt: "ByteDance 공식 예시: Seedream 5.0 Lite의 사실적인 성당. 내부와 햇빛 받는 파사드",
    },
    edit: {
      title: "표시한 휴대폰 사진",
      strip: "스케치 편집",
      body: "공식 예시: 색 상자와 동그라미가 토끼 스티커, 하트, 흰 곡선, 노란 별이 된다. 휴대폰과 손은 남는다.",
      alt: "ByteDance 공식 예시: 분홍 토끼 스티커, 하트, 노란 별이 들어간 편집 후 휴대폰 사진",
    },
  },
  editSteps: [
    {
      label: "표시",
      alt: "ByteDance 공식 예시: 휴대폰을 든 손. 화면에는 초록, 빨강, 분홍 표시가 이미 있다",
    },
    {
      label: "편집",
      alt: "ByteDance 공식 예시: 편집 후 같은 사진. 토끼 스티커, 하트, 흰 곡선, 노란 별",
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
    "Lite는 레이어를 나누지 않습니다. 위 스티커 편집은 이미지 한 장입니다. 나누려면 Seedream 5.0 Pro 도구를 씁니다.",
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
  tryBoundary:
    "이 체험은 등록된 화면 비율로 2K 또는 3K 이미지 한 장을 돌려줍니다. 경로 자체는 최대 네 장입니다. 생성하려면 로그인해야 합니다. 실행마다 크레딧을 씁니다. 실시간 웹 검색은 없습니다.",
  faqTitle: "그림만으로는 알 수 없는 것",
  sourcesEyebrow: "출처",
  sourcesTitle: "스틸은 공식 페이지에서.",
  sourcesBody:
    "이 스틸은 Seedream 5.0 Lite 페이지의 ByteDance 공식 예시입니다. Berryon이 만들지 않았습니다. 공식 모델의 웹 검색은 이 경로에서 쓸 수 없습니다.",
  sources: [
    {
      href: sourceHrefs[0],
      title: "Seedream 5.0 Lite",
      meta: "ByteDance Seed · 레이아웃, 슬라이드, 사진, 표시 편집",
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
