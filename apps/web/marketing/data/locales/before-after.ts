import type { MarketingLocale } from "../../lib/i18n";

export const beforeAfterRoute = "/before-after-image-maker";
export const beforeAfterAssets = {
  before: "/before-after-image-maker/music-desk-before.webp",
  after: "/before-after-image-maker/music-desk-after.webp",
};

const en = {
  title: "Before & After Image Maker",
  seoTitle: "Free Before and After Picture Generator | Berryon",
  description:
    "Put two photos side by side or stack them vertically. Add your own labels and download one comparison image, free, right in your browser.",
  shortDescription: "Combine two photos into one comparison image. Free PNG or JPG export.",
  eyebrow: "FREE · LOCAL IMAGE TOOL",
  start: "Make a comparison",
  tryExample: "Try these photos",
  exampleTitle: "The same desk, before and after tidying.",
  exampleNote:
    "AI-created sample photos of a music desk, shown before and after tidying. This tool arranges existing photos; it does not edit their contents.",
  beforeAlt:
    "Blue synthesizer and orange headphones on a desk with scattered notes and loose cables",
  afterAlt: "The same music desk with organized notes, headphones and neatly arranged cables",
  before: "Before",
  after: "After",
  editorTitle: "Make the change easy to see.",
  editorBody: "1. Choose two photos. 2. Adjust the layout. 3. Download your comparison.",
  upload: "Choose photo",
  replace: "Replace photo",
  fileHint: "JPG, PNG or WebP · up to 20 MB each",
  layout: "Layout",
  horizontal: "Side by side",
  vertical: "Top and bottom",
  shape: "Photo frame",
  square: "Square · 1:1",
  landscape: "Landscape · 4:3",
  portrait: "Portrait · 3:4",
  fit: "Image fit",
  contain: "Show whole photo",
  cover: "Fill frame (center crop)",
  labels: "Show labels",
  beforeLabel: "First photo label",
  afterLabel: "Second photo label",
  swap: "Swap photos",
  clear: "Clear photos",
  preview: "Your comparison",
  empty: "Your two photos will appear here.",
  missing: "Choose both photos to export.",
  processing: "Preparing photos…",
  exporting: "Preparing download…",
  download: "Download",
  downloaded: "Download started.",
  privacy:
    "Your photos stay on this device. No account, credits or watermark. Clear the photos or close this page when you are done.",
  outputNote:
    "2400 px on the long edge. Transparent areas and unused space export on white. Small originals may look softer when enlarged.",
  invalidFile: "Choose a JPG, PNG or WebP image no larger than 20 MB.",
  loadError: "This image could not be opened. Try another JPG, PNG or WebP file.",
  exportError: "Could not create the image. Please try again with smaller photos.",
  faqTitle: "Before you make your comparison",
  faqs: [
    {
      question: "Does this generate the ‘after’ photo for me?",
      answer:
        "No. Supply both photos yourself. This free before and after picture generator combines them into one labeled image. To change a photo first, use a Berryon image editing tool, then bring the result here.",
    },
    {
      question: "Can I use photos with different sizes?",
      answer:
        "Yes. ‘Show whole photo’ fits each image without stretching and adds white space when needed. ‘Fill frame’ crops around the center. Choose square, landscape or portrait frames and check the preview before exporting.",
    },
    {
      question: "Is this free and private?",
      answer:
        "Yes. Selecting photos and creating the PNG or JPG happen in your browser. Your selected files are not uploaded, and no login or credits are required. There is no saved online project or cross-device history.",
    },
    {
      question: "Can I download an interactive slider or video?",
      answer:
        "This tool exports a single still PNG or JPG, not a slider, GIF or video. Use it for photo editing comparisons, a room makeover, a design revision or a work-in-progress update.",
    },
  ],
  more: "Need to prepare the photos first?",
  allTools: "All free image tools",
  removeBackground: "Remove a background",
  openCanvas: "Edit in Berryon Canvas",
};

export type BeforeAfterCopy = typeof en;
export const beforeAfterCopy: Record<MarketingLocale, BeforeAfterCopy> = {
  en,
  "zh-CN": {
    title: "前后对比图制作器",
    seoTitle: "免费前后对比图制作器：两张照片拼成一张 | Berryon",
    description:
      "免费在线前后对比图制作器：支持上下左右对比照片拼接，自定义文字标签、边框与比例，全程在浏览器本地处理不上传服务器，一键导出高清 PNG 对比图。",
    shortDescription: "两张照片，一眼看清变化。免费导出 PNG 或 JPG。",
    eyebrow: "免费 · 本地图片工具",
    start: "制作对比图",
    tryExample: "试用这组照片",
    exampleTitle: "整理一下，变化一目了然。",
    exampleNote:
      "这组音乐桌面整理前后的示例照片由 AI 创作。本工具只排版已有照片，不会改变照片内容。",
    beforeAlt: "蓝色合成器和橙色耳机放在散落乐谱与线材的桌面上",
    afterAlt: "同一张音乐桌面，乐谱、耳机与线材已整理整齐",
    before: "之前",
    after: "之后",
    editorTitle: "让变化更直观。",
    editorBody: "1. 选择两张照片。2. 调整排版。3. 下载对比图。",
    upload: "选择照片",
    replace: "更换照片",
    fileHint: "JPG、PNG 或 WebP · 每张不超过 20 MB",
    layout: "排列方向",
    horizontal: "左右并排",
    vertical: "上下排列",
    shape: "单张画框",
    square: "正方形 · 1:1",
    landscape: "横向 · 4:3",
    portrait: "竖向 · 3:4",
    fit: "照片适配",
    contain: "完整显示照片",
    cover: "铺满画框（居中裁剪）",
    labels: "显示标签",
    beforeLabel: "第一张照片标签",
    afterLabel: "第二张照片标签",
    swap: "交换照片",
    clear: "清空照片",
    preview: "你的对比图",
    empty: "两张照片会显示在这里。",
    missing: "选择两张照片后即可导出。",
    processing: "正在准备照片…",
    exporting: "正在准备下载…",
    download: "下载",
    downloaded: "已开始下载。",
    privacy: "照片只保留在当前设备，无需账号、不扣积分、无水印。完成后可清空照片或关闭页面。",
    outputNote:
      "导出长边为 2400 像素。透明区域和留白使用白色背景。低分辨率原图放大后可能不够清晰。",
    invalidFile: "请选择不超过 20 MB 的 JPG、PNG 或 WebP 图片。",
    loadError: "无法打开这张图片，请尝试其他 JPG、PNG 或 WebP 文件。",
    exportError: "生成对比图失败，请换用较小的照片后重试。",
    faqTitle: "制作前，你可能想知道",
    faqs: [
      {
        question: "它会自动生成「之后」的照片吗？",
        answer:
          "不会。你需要提供两张照片，工具将它们排成一张带标签的对比图。如果需要先修改照片，可以使用 Berryon 的图片编辑工具，再把结果拿来对比。",
      },
      {
        question: "两张照片尺寸不同也能用吗？",
        answer:
          "可以。「完整显示照片」保留整张内容，不拉伸，必要时留白；「铺满画框」会居中裁剪。支持正方形、横向和竖向画框，导出前可直接预览。",
      },
      {
        question: "真的免费吗？照片会上传吗？",
        answer:
          "免费。选择照片和生成 PNG、JPG 都在浏览器内完成，不上传所选文件，无需登录或积分。这里不保存在线项目，也没有跨设备历史记录。",
      },
      {
        question: "能导出滑动对比效果或视频吗？",
        answer:
          "目前导出一张静态 PNG 或 JPG，不是滑块、GIF 或视频。适合修图对比、空间改造、设计修改或记录工作进展。",
      },
    ],
    more: "需要先处理照片？",
    allTools: "全部免费图片工具",
    removeBackground: "移除背景",
    openCanvas: "前往 Berryon 画布编辑",
  },
  ja: {
    title: "ビフォーアフター画像メーカー",
    seoTitle: "無料ビフォーアフター画像メーカー | Berryon",
    description:
      "2枚の写真を左右または上下に並べ、ラベルを付けて1枚の比較画像に。ブラウザ内で無料で作成・ダウンロードできます。",
    shortDescription: "2枚の写真で変化を伝える。PNG・JPGを無料で書き出し。",
    eyebrow: "無料 · ローカル画像ツール",
    start: "比較画像を作る",
    tryExample: "この写真で試す",
    exampleTitle: "少しの整理で、違いが見える。",
    exampleNote:
      "音楽デスクの整理前後を描いたAI制作のサンプル写真です。このツールは写真を並べるだけで、写真の内容は編集しません。",
    beforeAlt: "青いシンセサイザー、オレンジのヘッドホン、散らばった楽譜とケーブルの机",
    afterAlt: "楽譜、ヘッドホン、ケーブルが整理された同じ音楽デスク",
    before: "ビフォー",
    after: "アフター",
    editorTitle: "変化をひと目で伝える。",
    editorBody: "1. 写真を2枚選択。2. レイアウトを調整。3. 比較画像を保存。",
    upload: "写真を選ぶ",
    replace: "写真を変更",
    fileHint: "JPG・PNG・WebP · 各20 MBまで",
    layout: "並べ方",
    horizontal: "左右",
    vertical: "上下",
    shape: "写真の枠",
    square: "正方形 · 1:1",
    landscape: "横長 · 4:3",
    portrait: "縦長 · 3:4",
    fit: "写真の収め方",
    contain: "写真全体を表示",
    cover: "枠いっぱい（中央で切り抜き）",
    labels: "ラベルを表示",
    beforeLabel: "1枚目のラベル",
    afterLabel: "2枚目のラベル",
    swap: "写真を入れ替え",
    clear: "写真をクリア",
    preview: "比較画像",
    empty: "ここに2枚の写真が表示されます。",
    missing: "写真を2枚選ぶと書き出せます。",
    processing: "写真を準備中…",
    exporting: "ダウンロードを準備中…",
    download: "ダウンロード",
    downloaded: "ダウンロードを開始しました。",
    privacy:
      "写真はこの端末内で処理されます。アカウント・クレジット・透かしは不要。完了後は写真をクリアするかページを閉じてください。",
    outputNote:
      "長辺2400 pxで書き出します。透明部分と余白は白色です。小さな元画像は拡大するとぼやける場合があります。",
    invalidFile: "20 MB以下のJPG・PNG・WebPを選んでください。",
    loadError: "画像を開けませんでした。別のJPG・PNG・WebPをお試しください。",
    exportError: "画像を作成できませんでした。小さな写真で再度お試しください。",
    faqTitle: "比較画像を作る前に",
    faqs: [
      {
        question: "アフターの写真も生成しますか？",
        answer:
          "いいえ。2枚の写真をご用意ください。この無料ツールは写真をラベル付きの1枚に並べます。写真を加工する場合はBerryonの画像編集ツールを使い、結果をここに取り込んでください。",
      },
      {
        question: "サイズの違う写真も使えますか？",
        answer:
          "はい。全体表示は写真を引き伸ばさずに収め、必要に応じて白い余白を付けます。枠いっぱいでは中央を基準に切り抜きます。正方形・横長・縦長の枠を選び、プレビューで確認できます。",
      },
      {
        question: "無料ですか？写真はアップロードされますか？",
        answer:
          "無料です。PNG・JPGの作成はブラウザ内で完結し、選択した写真はアップロードされません。ログインもクレジットも不要です。オンライン保存や端末間の履歴共有はありません。",
      },
      {
        question: "スライダーや動画として保存できますか？",
        answer:
          "書き出せるのは1枚の静止画PNG・JPGです。スライダー・GIF・動画ではありません。写真加工、模様替え、デザイン修正や制作過程の比較に使えます。",
      },
    ],
    more: "先に写真を編集しますか？",
    allTools: "無料画像ツール一覧",
    removeBackground: "背景を削除",
    openCanvas: "Berryonキャンバスで編集",
  },
  ko: {
    title: "비포 애프터 이미지 만들기",
    seoTitle: "무료 비포 애프터 사진 만들기 | Berryon",
    description:
      "사진 두 장을 좌우 또는 위아래로 배치하고 라벨을 추가해 하나의 비교 이미지로 저장하세요. 브라우저에서 무료로 완성할 수 있습니다.",
    shortDescription: "사진 두 장으로 변화를 한눈에. PNG·JPG 무료 저장.",
    eyebrow: "무료 · 로컬 이미지 도구",
    start: "비교 이미지 만들기",
    tryExample: "이 사진으로 체험",
    exampleTitle: "조금만 정리해도 차이가 보여요.",
    exampleNote:
      "음악 작업 책상의 정리 전후를 담은 AI 제작 예시 사진입니다. 이 도구는 기존 사진을 배치하며 사진 내용은 수정하지 않습니다.",
    beforeAlt: "파란 신시사이저와 주황색 헤드폰, 흩어진 악보와 케이블이 놓인 책상",
    afterAlt: "악보와 헤드폰, 케이블이 정돈된 같은 음악 작업 책상",
    before: "이전",
    after: "이후",
    editorTitle: "변화를 한눈에 보여주세요.",
    editorBody: "1. 사진 두 장 선택. 2. 레이아웃 조정. 3. 비교 이미지 저장.",
    upload: "사진 선택",
    replace: "사진 변경",
    fileHint: "JPG·PNG·WebP · 각 20 MB 이하",
    layout: "배치 방향",
    horizontal: "좌우",
    vertical: "위아래",
    shape: "사진 프레임",
    square: "정사각형 · 1:1",
    landscape: "가로 · 4:3",
    portrait: "세로 · 3:4",
    fit: "사진 맞춤",
    contain: "사진 전체 표시",
    cover: "프레임 채우기 (중앙 자르기)",
    labels: "라벨 표시",
    beforeLabel: "첫 번째 사진 라벨",
    afterLabel: "두 번째 사진 라벨",
    swap: "사진 순서 바꾸기",
    clear: "사진 지우기",
    preview: "내 비교 이미지",
    empty: "사진 두 장이 여기에 표시됩니다.",
    missing: "사진 두 장을 선택하면 저장할 수 있어요.",
    processing: "사진 준비 중…",
    exporting: "다운로드 준비 중…",
    download: "다운로드",
    downloaded: "다운로드를 시작했어요.",
    privacy:
      "사진은 이 기기에서만 처리됩니다. 계정, 크레딧, 워터마크 없이 사용하세요. 작업 후 사진을 지우거나 페이지를 닫으면 됩니다.",
    outputNote:
      "긴 변 2400 px로 저장합니다. 투명 영역과 여백은 흰색이며 작은 원본은 확대 시 흐려질 수 있습니다.",
    invalidFile: "20 MB 이하의 JPG·PNG·WebP를 선택하세요.",
    loadError: "사진을 열 수 없어요. 다른 JPG·PNG·WebP 파일을 사용해 주세요.",
    exportError: "이미지를 만들지 못했어요. 더 작은 사진으로 다시 시도해 주세요.",
    faqTitle: "만들기 전에 알아두세요",
    faqs: [
      {
        question: "‘이후’ 사진도 자동으로 생성하나요?",
        answer:
          "아니요. 사진 두 장을 직접 준비해야 합니다. 이 무료 도구는 라벨을 붙여 하나의 비교 이미지로 합칩니다. 먼저 사진을 바꾸려면 Berryon 이미지 편집 도구를 사용한 뒤 결과를 가져오세요.",
      },
      {
        question: "사진 크기가 달라도 되나요?",
        answer:
          "네. 전체 표시는 사진을 늘이지 않고 맞추며 필요하면 흰 여백을 더합니다. 프레임 채우기는 중앙을 기준으로 자릅니다. 정사각형, 가로, 세로 프레임을 고르고 미리보기로 확인하세요.",
      },
      {
        question: "무료인가요? 사진은 업로드되나요?",
        answer:
          "무료입니다. PNG·JPG 생성은 브라우저에서 처리하며 선택한 사진은 업로드하지 않습니다. 로그인이나 크레딧이 필요 없고 온라인 프로젝트 저장이나 기기 간 기록 공유는 제공하지 않습니다.",
      },
      {
        question: "슬라이더나 영상으로 저장할 수 있나요?",
        answer:
          "현재는 정지 이미지 PNG·JPG 한 장으로 저장합니다. 슬라이더, GIF, 영상이 아닙니다. 사진 보정, 공간 변화, 디자인 수정, 작업 진행 상황 비교에 활용하세요.",
      },
    ],
    more: "먼저 사진을 준비해야 하나요?",
    allTools: "무료 이미지 도구 전체",
    removeBackground: "배경 제거",
    openCanvas: "Berryon 캔버스에서 편집",
  },
};
