import type { BrowserImageToolProof, BrowserImageToolUi } from "../browser-image-tool-types";

type WebpToJpgLocale = "en" | "ja" | "ko" | "zh-CN";

const proofAssets = [
  {
    id: "sneakers",
    src: "/home-proof/sneakers.webp",
    width: 1536,
    height: 1024,
  },
  {
    id: "watch",
    src: "/home-proof/watch.webp",
    width: 1536,
    height: 1024,
  },
  {
    id: "portrait",
    src: "/background-remover/portrait-original.webp",
    width: 888,
    height: 666,
  },
  {
    id: "product",
    src: "/home-proof/keyboard.webp",
    width: 1536,
    height: 1024,
  },
] as const;

type ProofId = (typeof proofAssets)[number]["id"];
type ProofText = Pick<
  BrowserImageToolProof,
  "alt" | "caption" | "outputLabel" | "sourceLabel" | "title"
>;

type WebpToJpgCopy = {
  title: string;
  shortTitle: string;
  eyebrow: string;
  description: string;
  seo: { title: string; description: string };
  inputHint: string;
  primaryAction: string;
  examples: Array<{ title: string; body: string }>;
  faqs: Array<{ question: string; answer: string }>;
  proofs: BrowserImageToolProof[];
  ui: BrowserImageToolUi;
};

function buildProofs(text: Record<ProofId, ProofText>): BrowserImageToolProof[] {
  return proofAssets.map((asset) => ({ ...asset, ...text[asset.id] }));
}

const en: WebpToJpgCopy = {
  title: "WebP to JPG",
  shortTitle: "WebP to JPG",
  eyebrow: "WEBP TO JPG",
  description:
    "Convert WebP to JPG or JPEG in your browser. Batch files stay on this device, with no upload. Transparent pixels flatten to white.",
  seo: {
    title: "WebP to JPG Converter | Turn WebP into JPEG Locally",
    description:
      "Turn WebP into JPEG locally. Convert a batch in your browser with no upload. JPG flattens transparency to white, and no account or credits are required.",
  },
  inputHint: "Drop WebP files, or any image your browser can read. Nothing is uploaded.",
  primaryAction: "Convert to JPG",
  examples: [
    {
      title: "Marketplace JPEG",
      body: "Export JPG files for listing forms that reject WebP.",
    },
    {
      title: "A folder of WebP",
      body: "Convert several WebP images in one pass and download each JPEG.",
    },
  ],
  faqs: [
    {
      question: "Can JPG keep transparency?",
      answer: "No. Transparent areas flatten onto a white background in the JPEG.",
    },
    {
      question: "Can I convert many WebP files?",
      answer: "Yes. Select a batch. Each file stays in the browser and downloads as JPG.",
    },
  ],
  proofs: buildProofs({
    sneakers: {
      alt: "White and red sneakers on a light gray studio background, shown as WebP-to-JPG format proof",
      title: "Sneaker listing",
      sourceLabel: "WebP source",
      outputLabel: "JPG output",
      caption: "Marketplace-ready JPEG for shops that reject WebP.",
    },
    watch: {
      alt: "Field watch with a navy nylon strap on a warm studio background, shown as WebP-to-JPG format proof",
      title: "Watch packshot",
      sourceLabel: "WebP source",
      outputLabel: "JPG output",
      caption: "A catalog JPEG for uploads that still expect JPG.",
    },
    portrait: {
      alt: "Portrait of a woman in a rust sweater, shown as WebP-to-JPG format proof",
      title: "Portrait export",
      sourceLabel: "WebP source",
      outputLabel: "JPG output",
      caption: "A JPEG copy for editors and forms that expect JPG.",
    },
    product: {
      alt: "Dark mechanical keyboard with cream keycaps on a light gray studio background, shown as WebP-to-JPG format proof",
      title: "Keyboard packshot",
      sourceLabel: "WebP source",
      outputLabel: "JPG output",
      caption: "A catalog JPEG of the keyboard for uploads that still expect JPG.",
    },
  }),
  ui: {
    dropTitle: "Drop image files here",
    settings: "Settings",
    outputFormat: "Output format",
    quality: (percent) => `Quality ${percent}%`,
    reset: "Reset",
    processing: "Processing...",
    outputTitle: "Output",
    downloadable: (count) => `${count} downloadable ${count === 1 ? "file" : "files"}`,
    downloadAll: "Download all",
    editInCanvas: "Edit in Berryon canvas",
    noOutputTitle: "No output yet",
    noOutputBody: "Process local files to create downloadable output here.",
    invalidFile: "Upload PNG, JPG, WebP, or another browser-readable image file.",
    readFailed: "Could not read this image. Try another file or a smaller image.",
    proofEyebrow: "FORMAT PROOF",
    proofTitle: "WebP source → marketplace JPEG",
    proofNote:
      "These studio stills are existing WebP files on the Berryon CDN. The converter downloads a JPG. Opaque photos look the same; transparent pixels flatten to white.",
    examplesEyebrow: "EXAMPLES",
    faqSummary: "FAQ",
    relatedEyebrow: "MORE LOCAL IMAGE TOOLS",
    relatedTitle: "Keep the prep work in the browser.",
    viewAll: "View all image tools",
  },
};

const zhCN: WebpToJpgCopy = {
  title: "WebP 转 JPG",
  shortTitle: "WebP 转 JPG",
  eyebrow: "WEBP 转 JPG",
  description:
    "在浏览器里把 WebP 转成 JPG 或 JPEG。批量文件留在本机，不会上传。透明像素会压成白色。",
  seo: {
    title: "WebP 转 JPG｜在浏览器里把 WebP 转成 JPEG",
    description:
      "在本地把 WebP 转成 JPEG。浏览器内批量转换，文件不上传。JPG 会把透明区域变成白色，无需账号，也不消耗点数。",
  },
  inputHint: "拖入 WebP，或浏览器能读取的图片。文件不会上传。",
  primaryAction: "转为 JPG",
  examples: [
    {
      title: "商品图 JPEG",
      body: "导出 JPG，给不接受 WebP 的上架表单使用。",
    },
    {
      title: "一批 WebP",
      body: "一次转换多张 WebP，并分别下载 JPEG。",
    },
  ],
  faqs: [
    {
      question: "JPG 能保留透明吗？",
      answer: "不能。透明区域在 JPEG 里会铺成白色背景。",
    },
    {
      question: "可以一次转很多张 WebP 吗？",
      answer: "可以。选择一批文件，每张都在浏览器里处理，并下载为 JPG。",
    },
  ],
  proofs: buildProofs({
    sneakers: {
      alt: "浅灰背景上的白红运动鞋，用作 WebP 转 JPG 的格式示例",
      title: "运动鞋商品图",
      sourceLabel: "WebP 源文件",
      outputLabel: "JPG 输出",
      caption: "可直接上架的 JPEG，适合拒绝 WebP 的店铺。",
    },
    watch: {
      alt: "海军蓝尼龙表带的野战表，暖色棚拍背景，用作 WebP 转 JPG 的格式示例",
      title: "手表商品图",
      sourceLabel: "WebP 源文件",
      outputLabel: "JPG 输出",
      caption: "仍要求 JPG 的上传位，用这张目录 JPEG。",
    },
    portrait: {
      alt: "穿锈红色毛衣的人像，用作 WebP 转 JPG 的格式示例",
      title: "人像导出",
      sourceLabel: "WebP 源文件",
      outputLabel: "JPG 输出",
      caption: "给仍要求 JPG 的编辑器和表单准备的 JPEG。",
    },
    product: {
      alt: "浅灰背景上的深色机械键盘，奶油色键帽，用作 WebP 转 JPG 的格式示例",
      title: "键盘商品图",
      sourceLabel: "WebP 源文件",
      outputLabel: "JPG 输出",
      caption: "仍要求 JPG 的上传位，用这张键盘目录 JPEG。",
    },
  }),
  ui: {
    dropTitle: "把图片拖到这里",
    settings: "设置",
    outputFormat: "输出格式",
    quality: (percent) => `质量 ${percent}%`,
    reset: "重置",
    processing: "处理中...",
    outputTitle: "输出",
    downloadable: (count) => `${count} 个可下载文件`,
    downloadAll: "下载全部",
    editInCanvas: "在 Berryon 画布中编辑",
    noOutputTitle: "还没有输出",
    noOutputBody: "在本地处理文件后，可下载结果会出现在这里。",
    invalidFile: "请上传 PNG、JPG、WebP，或浏览器能读取的图片。",
    readFailed: "无法读取这张图片。请换一个文件，或试一张更小的图。",
    proofEyebrow: "格式示例",
    proofTitle: "WebP 源文件 → 可上架 JPEG",
    proofNote:
      "这些棚拍静帧是 Berryon CDN 上已有的 WebP。转换器会下载 JPG。不透明照片看起来一样；透明像素会变成白色。",
    examplesEyebrow: "示例",
    faqSummary: "常见问题",
    relatedEyebrow: "更多本地图片工具",
    relatedTitle: "准备工作留在浏览器里。",
    viewAll: "查看全部图片工具",
  },
};

const ja: WebpToJpgCopy = {
  title: "WebPをJPGに変換",
  shortTitle: "WebPをJPGに",
  eyebrow: "WEBP から JPG",
  description:
    "ブラウザで WebP を JPG / JPEG に変換します。まとめて処理してもファイルはこの端末に残り、アップロードしません。透明な部分は白になります。",
  seo: {
    title: "WebPをJPGに変換｜ブラウザでJPEGへ",
    description:
      "WebP をローカルで JPEG に変換。アップロードなしでまとめて処理できます。透明部分は白になり、アカウントもクレジットも不要です。",
  },
  inputHint: "WebP、またはブラウザが読める画像をドロップ。アップロードはしません。",
  primaryAction: "JPG に変換",
  examples: [
    {
      title: "出品用 JPEG",
      body: "WebP を受け付けない出品フォーム向けに JPG を書き出します。",
    },
    {
      title: "WebP をまとめて",
      body: "複数の WebP を一度に変換し、JPEG をそれぞれダウンロードします。",
    },
  ],
  faqs: [
    {
      question: "JPG は透明を保てますか？",
      answer: "保てません。透明な部分は JPEG では白い背景になります。",
    },
    {
      question: "WebP をまとめて変換できますか？",
      answer:
        "できます。複数ファイルを選ぶと、それぞれブラウザ内で JPG としてダウンロードされます。",
    },
  ],
  proofs: buildProofs({
    sneakers: {
      alt: "薄いグレー背景の白と赤のスニーカー。WebP から JPG への形式例",
      title: "スニーカー出品画像",
      sourceLabel: "WebP ソース",
      outputLabel: "JPG 出力",
      caption: "WebP を受け付けない店舗向けの、出品できる JPEG。",
    },
    watch: {
      alt: "ネイビーのナイロンベルトのフィールドウォッチ。WebP から JPG への形式例",
      title: "時計の商品写真",
      sourceLabel: "WebP ソース",
      outputLabel: "JPG 出力",
      caption: "まだ JPG を求めるアップロード先向けのカタログ JPEG。",
    },
    portrait: {
      alt: "錆色のセーターを着た人物のポートレート。WebP から JPG への形式例",
      title: "ポートレート書き出し",
      sourceLabel: "WebP ソース",
      outputLabel: "JPG 出力",
      caption: "JPG を求める編集ツールやフォーム向けの JPEG。",
    },
    product: {
      alt: "明るいグレー背景のダークなメカニカルキーボード。クリーム色のキーキャップ。WebP から JPG への形式例",
      title: "キーボードの商品写真",
      sourceLabel: "WebP ソース",
      outputLabel: "JPG 出力",
      caption: "まだ JPG を求めるアップロード先向けのキーボード JPEG。",
    },
  }),
  ui: {
    dropTitle: "ここに画像をドロップ",
    settings: "設定",
    outputFormat: "出力形式",
    quality: (percent) => `品質 ${percent}%`,
    reset: "リセット",
    processing: "処理中...",
    outputTitle: "出力",
    downloadable: (count) => `ダウンロードできるファイル ${count} 件`,
    downloadAll: "すべてダウンロード",
    editInCanvas: "Berryon キャンバスで編集",
    noOutputTitle: "出力はまだありません",
    noOutputBody: "ローカルで処理すると、ダウンロードできる結果がここに出ます。",
    invalidFile: "PNG、JPG、WebP、またはブラウザが読める画像を選んでください。",
    readFailed: "この画像を読み込めませんでした。別のファイルか、より小さい画像を試してください。",
    proofEyebrow: "形式の実例",
    proofTitle: "WebP ソース → 出品用 JPEG",
    proofNote:
      "これらのスタジオ写真は Berryon CDN 上の既存 WebP です。変換すると JPG をダウンロードします。不透明な写真はそのまま、透明部分は白になります。",
    examplesEyebrow: "例",
    faqSummary: "よくある質問",
    relatedEyebrow: "ほかのローカル画像ツール",
    relatedTitle: "下準備はこのブラウザで。",
    viewAll: "画像ツールをすべて見る",
  },
};

const ko: WebpToJpgCopy = {
  title: "WebP를 JPG로 변환",
  shortTitle: "WebP를 JPG로",
  eyebrow: "WEBP에서 JPG로",
  description:
    "브라우저에서 WebP를 JPG 또는 JPEG로 변환합니다. 여러 장도 이 기기에 남고 업로드하지 않습니다. 투명한 픽셀은 흰색으로 붙습니다.",
  seo: {
    title: "WebP를 JPG로 변환 | 브라우저에서 JPEG로",
    description:
      "WebP를 로컬에서 JPEG로 바꿉니다. 업로드 없이 브라우저에서 여러 장을 변환합니다. 투명 영역은 흰색이 되며 계정과 크레딧이 필요 없습니다.",
  },
  inputHint: "WebP 또는 브라우저가 읽는 이미지를 놓으세요. 업로드하지 않습니다.",
  primaryAction: "JPG로 변환",
  examples: [
    {
      title: "마켓 JPEG",
      body: "WebP를 받지 않는 등록 양식용 JPG를 보냅니다.",
    },
    {
      title: "WebP 여러 장",
      body: "WebP 여러 장을 한 번에 변환하고 JPEG를 각각 받습니다.",
    },
  ],
  faqs: [
    {
      question: "JPG는 투명도를 유지하나요?",
      answer: "유지하지 않습니다. 투명한 영역은 JPEG에서 흰 배경이 됩니다.",
    },
    {
      question: "WebP를 여러 장 변환할 수 있나요?",
      answer: "가능합니다. 여러 파일을 고르면 각각 브라우저에서 JPG로 내려받습니다.",
    },
  ],
  proofs: buildProofs({
    sneakers: {
      alt: "밝은 회색 배경의 흰색과 빨간색 스니커즈. WebP를 JPG로 바꾸는 형식 예시",
      title: "스니커즈 상품 이미지",
      sourceLabel: "WebP 원본",
      outputLabel: "JPG 출력",
      caption: "WebP를 거부하는 스토어에 올릴 수 있는 JPEG.",
    },
    watch: {
      alt: "네이비 나일론 스트랩 필드 워치. WebP를 JPG로 바꾸는 형식 예시",
      title: "시계 팩샷",
      sourceLabel: "WebP 원본",
      outputLabel: "JPG 출력",
      caption: "아직 JPG를 요구하는 업로드용 카탈로그 JPEG.",
    },
    portrait: {
      alt: "녹슨 색 스웨터를 입은 인물 사진. WebP를 JPG로 바꾸는 형식 예시",
      title: "인물 내보내기",
      sourceLabel: "WebP 원본",
      outputLabel: "JPG 출력",
      caption: "JPG를 기대하는 편집기와 양식용 JPEG.",
    },
    product: {
      alt: "밝은 회색 배경의 어두운 기계식 키보드와 크림색 키캡. WebP를 JPG로 바꾸는 형식 예시",
      title: "키보드 상품 사진",
      sourceLabel: "WebP 원본",
      outputLabel: "JPG 출력",
      caption: "아직 JPG를 요구하는 업로드용 키보드 JPEG.",
    },
  }),
  ui: {
    dropTitle: "여기에 이미지를 놓기",
    settings: "설정",
    outputFormat: "출력 형식",
    quality: (percent) => `품질 ${percent}%`,
    reset: "초기화",
    processing: "처리 중...",
    outputTitle: "출력",
    downloadable: (count) => `다운로드 파일 ${count}개`,
    downloadAll: "전체 다운로드",
    editInCanvas: "Berryon 캔버스에서 편집",
    noOutputTitle: "아직 출력이 없습니다",
    noOutputBody: "로컬에서 처리하면 받을 수 있는 결과가 여기에 나타납니다.",
    invalidFile: "PNG, JPG, WebP 또는 브라우저가 읽는 이미지를 올리세요.",
    readFailed: "이 이미지를 읽지 못했습니다. 다른 파일이나 더 작은 이미지를 시도하세요.",
    proofEyebrow: "형식 예시",
    proofTitle: "WebP 원본 → 등록용 JPEG",
    proofNote:
      "이 스튜디오 사진은 Berryon CDN에 있는 WebP입니다. 변환기는 JPG를 내려받습니다. 불투명한 사진은 그대로 보이고, 투명 픽셀은 흰색이 됩니다.",
    examplesEyebrow: "예시",
    faqSummary: "자주 묻는 질문",
    relatedEyebrow: "다른 로컬 이미지 도구",
    relatedTitle: "준비 작업은 브라우저에서.",
    viewAll: "이미지 도구 모두 보기",
  },
};

export const webpToJpgCopy: Record<WebpToJpgLocale, WebpToJpgCopy> = {
  en,
  "zh-CN": zhCN,
  ja,
  ko,
};
