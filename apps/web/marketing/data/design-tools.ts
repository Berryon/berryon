import type { DesignToolKind } from "../lib/design-tools";
import type { MarketingLocale } from "../lib/i18n";

export type DesignToolPage = {
  kind: DesignToolKind;
  route: string;
  source: string;
  result: string;
};

export const designToolPages: readonly DesignToolPage[] = [
  {
    kind: "ascii",
    route: "/ascii-art-generator",
    source: "/design-tools/ascii-source.webp",
    result: "/design-tools/ascii-result.webp",
  },
  {
    kind: "dither",
    route: "/image-dithering",
    source: "/design-tools/dither-source.webp",
    result: "/design-tools/dither-result.webp",
  },
  {
    kind: "swiss",
    route: "/swiss-poster-maker",
    source: "/design-tools/swiss-source.webp",
    result: "/design-tools/swiss-result.webp",
  },
  {
    kind: "brutalist",
    route: "/brutalist-poster-maker",
    source: "/design-tools/brutalist-source.webp",
    result: "/design-tools/brutalist-result.webp",
  },
];

export function getDesignToolPageByRoute(route: string): DesignToolPage | undefined {
  return designToolPages.find((page) => page.route === route.replace(/\/+$/, ""));
}

type PageCopy = {
  title: string;
  eyebrow: string;
  description: string;
  seoTitle: string;
  seoDescription: string;
  example: string;
  imageAlt: string;
};
type UiCopy = {
  exampleButton: string;
  uploadButton: string;
  dropHint: string;
  settings: string;
  preview: string;
  before: string;
  after: string;
  density: string;
  texture: string;
  palette: string;
  method: string;
  ratio: string;
  title: string;
  subtitle: string;
  detail: string;
  ordered: string;
  floyd: string;
  ink: string;
  amber: string;
  terminal: string;
  downloadPng: string;
  downloadTxt: string;
  rendering: string;
  noImage: string;
  loadError: string;
  renderError: string;
  longText: string;
  localNote: string;
  nextTitle: string;
  aiLink: string;
  pricingLink: string;
  styles: string;
};

export const designToolCopy: Record<
  MarketingLocale,
  { ui: UiCopy; pages: Record<DesignToolKind, PageCopy> }
> = {
  en: {
    ui: {
      exampleButton: "Try this example",
      uploadButton: "Upload your image",
      dropHint: "PNG, JPG or WebP stays in your browser",
      settings: "Make it yours",
      preview: "Live preview",
      before: "Source",
      after: "Result",
      density: "Character density",
      texture: "Texture detail",
      palette: "Palette",
      method: "Dithering method",
      ratio: "Poster ratio",
      title: "Headline",
      subtitle: "Subheading",
      detail: "Small print",
      ordered: "Ordered grid",
      floyd: "Floyd–Steinberg",
      ink: "Ink",
      amber: "Amber",
      terminal: "Terminal",
      downloadPng: "Download PNG",
      downloadTxt: "Download text",
      rendering: "Rendering…",
      noImage: "Upload an image or try the example to begin.",
      loadError: "Could not read that image. Try another PNG, JPG or WebP.",
      renderError: "Could not render this image. Try a smaller file.",
      longText: "This text is too long for the poster. Shorten it or choose a taller ratio.",
      localNote: "Free, private and made in your browser. Your image is not uploaded.",
      nextTitle: "Want to take it further?",
      aiLink: "Explore Dreamcore AI",
      pricingLink: "View subscription plans",
      styles: "Styles",
    },
    pages: {
      ascii: {
        title: "ASCII art generator",
        eyebrow: "TYPE AS IMAGE",
        description:
          "Turn a photograph into character art. Adjust the detail and palette, then save a sharp PNG or plain text.",
        seoTitle: "Free ASCII Art Generator from Images | Berryon",
        seoDescription:
          "Convert an image to ASCII art in your browser. Choose character density and palette, then download PNG or text for free.",
        example: "Use the black bird example",
        imageAlt: "Black bird silhouette translated into ASCII characters",
      },
      dither: {
        title: "Image dithering",
        eyebrow: "PIXELS WITH INTENT",
        description:
          "Give your image a precise two-tone print texture with ordered or Floyd–Steinberg dithering. Keep the subject; change the surface.",
        seoTitle: "Free Image Dithering Tool | Berryon",
        seoDescription:
          "Dither images locally with ordered or Floyd–Steinberg methods and three palettes. Preview and download PNG for free.",
        example: "Use the half-face portrait example",
        imageAlt: "Half-face portrait converted to a two-tone dither",
      },
      swiss: {
        title: "Swiss poster maker",
        eyebrow: "GRID / IMAGE / TYPE",
        description:
          "Make a disciplined graphic poster from your image and words. Edit every line and choose a print-ready ratio.",
        seoTitle: "Free Swiss Poster Maker | Berryon",
        seoDescription:
          "Create a Swiss-inspired poster from your image and editable typography. Preview and download PNG locally for free.",
        example: "Use the Tokyo window example",
        imageAlt: "White Tokyo window grid composed as a Swiss poster",
      },
      brutalist: {
        title: "Brutalist poster maker",
        eyebrow: "RAW FORM / LOUD TYPE",
        description:
          "Build a bold poster with hard edges, a striking image and oversized typography. Your words stay editable until export.",
        seoTitle: "Free Brutalist Poster Maker | Berryon",
        seoDescription:
          "Create a brutalist poster with your own image, headline and details. Export PNG in your browser for free.",
        example: "Use the concrete example",
        imageAlt: "Monochrome concrete composed as a brutalist poster",
      },
    },
  },
  "zh-CN": {
    ui: {
      exampleButton: "试用示例",
      uploadButton: "上传图片",
      dropHint: "PNG、JPG 或 WebP，仅在浏览器中处理",
      settings: "调整设计",
      preview: "实时预览",
      before: "原图",
      after: "效果",
      density: "字符密度",
      texture: "颗粒细节",
      palette: "配色",
      method: "抖动算法",
      ratio: "海报比例",
      title: "主标题",
      subtitle: "副标题",
      detail: "补充文字",
      ordered: "有序网格",
      floyd: "Floyd–Steinberg",
      ink: "黑白墨色",
      amber: "琥珀色",
      terminal: "终端绿",
      downloadPng: "下载 PNG",
      downloadTxt: "下载文字",
      rendering: "正在渲染…",
      noImage: "上传图片或试用示例开始制作。",
      loadError: "无法读取图片，请换一张 PNG、JPG 或 WebP。",
      renderError: "无法渲染图片，请尝试尺寸更小的文件。",
      longText: "文字超出海报空间，请精简内容或选择更高的比例。",
      localNote: "免费、私密，在浏览器中完成；图片不会上传。",
      nextTitle: "想继续探索？",
      aiLink: "探索 Dreamcore AI",
      pricingLink: "查看订阅方案",
      styles: "风格",
    },
    pages: {
      ascii: {
        title: "ASCII 字符画生成器",
        eyebrow: "让字符成为图像",
        description: "把照片变成字符画。调整细节和配色，下载清晰 PNG 或纯文本。",
        seoTitle: "免费 ASCII 字符画生成器 | Berryon",
        seoDescription:
          "免费在线 ASCII 字符画生成器与图片转字符画工具：全程在浏览器本地运行，无需上传原图，自由调节字符密度与配色，导出清晰 PNG 或纯文本。",
        example: "使用黑鸟剪影示例",
        imageAlt: "由字符组成的黑鸟剪影",
      },
      dither: {
        title: "图片抖动效果",
        eyebrow: "精心设计的像素",
        description: "用有序网格或 Floyd–Steinberg 算法制作双色印刷质感，保留画面主体。",
        seoTitle: "免费图片抖动工具 | Berryon",
        seoDescription:
          "免费在线图片抖动处理工具：在浏览器本地使用有序网格或 Floyd–Steinberg 算法制作复古双色像素与印刷网点效果，实时预览并下载 PNG。",
        example: "使用半面人像示例",
        imageAlt: "半面人像的双色抖动效果",
      },
      swiss: {
        title: "瑞士风海报制作器",
        eyebrow: "网格 / 图像 / 字体",
        description: "用自己的图片与文字，制作秩序鲜明的平面海报。每行文字都可编辑。",
        seoTitle: "免费瑞士风海报制作器 | Berryon",
        seoDescription:
          "免费在线瑞士风海报制作器：上传照片、自定义网格比例与多层字体文案，全程在浏览器本地实时排版预览，快速导出高清晰度瑞士国际主义海报 PNG。",
        example: "使用东京白色窗格示例",
        imageAlt: "东京白色窗格制作的瑞士风海报",
      },
      brutalist: {
        title: "粗野主义海报制作器",
        eyebrow: "粗粝形式 / 醒目文字",
        description: "用硬朗边界、醒目图片和大字标题制作海报，导出前随时修改文案。",
        seoTitle: "免费粗野主义海报制作器 | Berryon",
        seoDescription:
          "免费在线粗野主义海报制作器：上传图片并自由编辑粗粝边框、醒目大字标题与细节信息，在浏览器本地实时预览，无需登录即可免费导出 PNG 海报。",
        example: "使用混凝土示例",
        imageAlt: "单色混凝土制作的粗野主义海报",
      },
    },
  },
  ja: {
    ui: {
      exampleButton: "サンプルを試す",
      uploadButton: "画像をアップロード",
      dropHint: "PNG・JPG・WebP をブラウザ内で処理",
      settings: "デザインを調整",
      preview: "ライブプレビュー",
      before: "元画像",
      after: "完成画像",
      density: "文字の密度",
      texture: "粒子の細かさ",
      palette: "配色",
      method: "ディザリング方式",
      ratio: "ポスター比率",
      title: "見出し",
      subtitle: "サブ見出し",
      detail: "補足テキスト",
      ordered: "規則的なパターン",
      floyd: "Floyd–Steinberg",
      ink: "インク",
      amber: "アンバー",
      terminal: "ターミナル",
      downloadPng: "PNG を保存",
      downloadTxt: "テキストを保存",
      rendering: "レンダリング中…",
      noImage: "画像を選ぶか、サンプルを試してください。",
      loadError: "画像を読み込めませんでした。別の PNG・JPG・WebP をお試しください。",
      renderError: "画像を描画できませんでした。小さいファイルをお試しください。",
      longText: "文字がポスターに収まりません。短くするか縦長の比率を選んでください。",
      localNote: "無料・非公開。画像はアップロードされず、ブラウザ内で処理されます。",
      nextTitle: "さらに作ってみますか？",
      aiLink: "Dreamcore AI を見る",
      pricingLink: "サブスクリプションを見る",
      styles: "スタイル",
    },
    pages: {
      ascii: {
        title: "ASCII アート生成",
        eyebrow: "文字を画像に",
        description:
          "写真を文字のアートに変換。密度と配色を調整し、PNG またはテキストを保存できます。",
        seoTitle: "無料 ASCII アート生成 | Berryon",
        seoDescription:
          "ブラウザ完結の無料 ASCII アート生成ツール。画像はサーバーに送信せずローカル処理し、文字密度や配色を細かく調整して PNG やテキストで保存できます。",
        example: "黒い鳥のシルエットを使う",
        imageAlt: "文字で表現した黒い鳥のシルエット",
      },
      dither: {
        title: "画像ディザリング",
        eyebrow: "意図を持ったピクセル",
        description:
          "規則的なパターンか Floyd–Steinberg 方式で、被写体を生かした二色の印刷風画像に。",
        seoTitle: "無料画像ディザリング | Berryon",
        seoDescription:
          "ブラウザ内で完結する無料画像ディザリングツール。規則的パターンや Floyd–Steinberg 方式と配色を選び、レトロな二色印刷風の PNG を保存できます。",
        example: "顔の半分を写した写真を使う",
        imageAlt: "二色にディザリングした半顔の人物写真",
      },
      swiss: {
        title: "スイス風ポスター作成",
        eyebrow: "グリッド / 画像 / 文字",
        description: "画像と編集可能な文字から、整ったグラフィックポスターを作成できます。",
        seoTitle: "無料スイス風ポスター作成 | Berryon",
        seoDescription:
          "グリッド構成とタイポグラフィが際立つスイス風ポスターをブラウザ内で無料作成。写真アップロード、比率変更、全テキスト編集に対応し PNG で保存できます。",
        example: "東京の白い窓格子を使う",
        imageAlt: "東京の白い窓格子を使ったスイス風ポスター",
      },
      brutalist: {
        title: "ブルータリズム風ポスター作成",
        eyebrow: "大胆な形 / 大きな文字",
        description:
          "力強い境界線と大きな文字で、印象的なポスターを作成。文言は保存直前まで編集可能です。",
        seoTitle: "無料ブルータリズム風ポスター作成 | Berryon",
        seoDescription:
          "大胆な枠線と大きな見出しでブルータリズム風ポスターをブラウザ内で無料制作。写真や見出し、補足テキストを直前まで編集し、そのまま PNG 保存できます。",
        example: "コンクリートの写真を使う",
        imageAlt: "モノクロのコンクリートを使ったブルータリズム風ポスター",
      },
    },
  },
  ko: {
    ui: {
      exampleButton: "예시 사용하기",
      uploadButton: "이미지 업로드",
      dropHint: "PNG, JPG, WebP를 브라우저에서만 처리",
      settings: "디자인 조정",
      preview: "실시간 미리보기",
      before: "원본",
      after: "결과",
      density: "문자 밀도",
      texture: "입자 세밀도",
      palette: "색상",
      method: "디더링 방식",
      ratio: "포스터 비율",
      title: "제목",
      subtitle: "부제목",
      detail: "상세 문구",
      ordered: "규칙 패턴",
      floyd: "Floyd–Steinberg",
      ink: "잉크",
      amber: "앰버",
      terminal: "터미널",
      downloadPng: "PNG 다운로드",
      downloadTxt: "텍스트 다운로드",
      rendering: "렌더링 중…",
      noImage: "이미지를 올리거나 예시를 사용해 시작하세요.",
      loadError: "이미지를 읽을 수 없습니다. 다른 PNG, JPG, WebP를 사용해 보세요.",
      renderError: "이미지를 렌더링할 수 없습니다. 더 작은 파일을 사용해 보세요.",
      longText: "문구가 포스터에 들어가지 않습니다. 줄이거나 세로로 긴 비율을 선택하세요.",
      localNote: "무료이며 비공개입니다. 이미지는 업로드되지 않고 브라우저에서 처리됩니다.",
      nextTitle: "더 만들어 볼까요?",
      aiLink: "Dreamcore AI 살펴보기",
      pricingLink: "구독 요금제 보기",
      styles: "스타일",
    },
    pages: {
      ascii: {
        title: "ASCII 아트 생성기",
        eyebrow: "문자로 만든 이미지",
        description:
          "사진을 문자 아트로 바꾸세요. 밀도와 색상을 조정한 뒤 PNG나 텍스트로 저장할 수 있습니다.",
        seoTitle: "무료 ASCII 아트 생성기 | Berryon",
        seoDescription:
          "브라우저에서 이미지를 무료로 ASCII 아트로 변환하세요. 서버 업로드 없이 로컬에서 문자 밀도와 색상을 조절하고 선명한 PNG나 텍스트로 저장할 수 있습니다.",
        example: "검은 새 실루엣 예시 사용",
        imageAlt: "문자로 표현한 검은 새 실루엣",
      },
      dither: {
        title: "이미지 디더링",
        eyebrow: "의도적인 픽셀",
        description:
          "규칙 패턴이나 Floyd–Steinberg 방식으로 피사체를 살린 두 가지 색의 인쇄 질감을 만드세요.",
        seoTitle: "무료 이미지 디더링 도구 | Berryon",
        seoDescription:
          "브라우저에서 무료로 이미지를 디더링해 복고풍 2색 인쇄 질감을 만드세요. 규칙 패턴과 Floyd–Steinberg 방식, 색상을 고르고 PNG로 바로 저장합니다.",
        example: "얼굴 절반 인물 예시 사용",
        imageAlt: "두 가지 색으로 디더링한 얼굴 절반 인물 사진",
      },
      swiss: {
        title: "스위스 스타일 포스터 제작",
        eyebrow: "그리드 / 이미지 / 타이포",
        description:
          "내 이미지와 문구로 정돈된 그래픽 포스터를 만드세요. 모든 문구를 편집할 수 있습니다.",
        seoTitle: "무료 스위스 스타일 포스터 제작 | Berryon",
        seoDescription:
          "내 사진과 문구로 정돈된 스위스 스타일 그래픽 포스터를 브라우저에서 무료로 만드세요. 그리드 비율과 모든 텍스트를 편집하고 고화질 PNG로 저장할 수 있습니다.",
        example: "도쿄의 흰 창문 격자 예시 사용",
        imageAlt: "도쿄의 흰 창문 격자로 만든 스위스 스타일 포스터",
      },
      brutalist: {
        title: "브루탈리즘 포스터 제작",
        eyebrow: "거친 형태 / 큰 글자",
        description:
          "강한 선과 큰 글자로 개성 있는 포스터를 만드세요. 내보내기 전까지 문구를 편집할 수 있습니다.",
        seoTitle: "무료 브루탈리즘 포스터 제작 | Berryon",
        seoDescription:
          "강한 테두리와 굵은 타이포그래피로 브루탈리즘 포스터를 브라우저에서 무료 제작하세요. 사진, 제목, 세부 문구를 실시간 편집해 PNG로 즉시 다운로드합니다.",
        example: "콘크리트 예시 사용",
        imageAlt: "흑백 콘크리트로 만든 브루탈리즘 포스터",
      },
    },
  },
};
