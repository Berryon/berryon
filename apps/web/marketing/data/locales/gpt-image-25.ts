import type { MarketingLocale } from "../../lib/i18n";

const en = {
  model: {
    title: "GPT Image 2.5: from a rough idea to a finished image",
    description:
      "Generate and edit images with GPT Image 2.5 Flare and Sunburst. Compare sketch-to-photo results, follow multi-turn edits, explore four visual styles and try a typography poster brief.",
    seoTitle: "GPT Image 2.5 Image Generator & Editor | Berryon",
  },
  sketch: {
    title: "Sketch the composition. Bring it to life.",
    description:
      "Turn a sketch into a realistic image with AI. Upload your drawing or open a sketch board, describe the materials and style, then keep refining the result.",
    seoTitle: "AI Sketch to Image — Turn Drawings into Photos | Berryon",
  },
  draw: "Draw in Canvas",
  try: "Try an example",
  before: "Input",
  after: "Generated result",
  compare: "Compare the input and generated image",
  examples: "Start with a few lines. Keep the important details.",
  evidence:
    "Original Berryon examples, generated with GPT Image 2.5 through APIMart. 1024 × 1024, medium quality. Results vary with the drawing and prompt.",
  tryInput: "Use this input",
  loaded: "Example loaded. Review the prompt below.",
  loadFailed: "Could not load this example. Please try again.",
  runnerTitle: "Make it your own",
  runnerBody: "Upload your image or choose an example. Edit the prompt before generating.",
  choose: "Choose a model for the next step",
  flare: "Flare — explore a direction",
  flareBody:
    "Start with a sketch or a written brief. Flare is the default for these sketch examples.",
  sunburst: "Sunburst — refine a detail",
  sunburstBody:
    "Use an existing image and describe the change. The lamp example changes its shade while retaining the surrounding composition.",
  stepsTitle: "From sketch to finished image",
  steps: [
    "Draw the outline and place the important objects. A few lines and color blocks are enough to start.",
    "Describe the finish: subject, materials, lighting, style, and what to preserve.",
    "Generate a result, compare it with your sketch, then change the drawing or edit the image in Canvas.",
  ],
  faqTitle: "Questions before you start",
  faqs: [
    [
      "Do I need drawing skills?",
      "No. Clear silhouettes and object positions are more useful than polished line work. You can also upload a photo of a paper sketch.",
    ],
    [
      "Will the image match my drawing exactly?",
      "The sketch guides composition; it is not a geometry constraint. Review proportions and small details, and refine the drawing or prompt when needed.",
    ],
    [
      "What can I use on this page?",
      "Text and image input, one medium-quality result, and downloadable output. Canvas also offers low and high quality, batch generation, valid custom dimensions, and continued image editing.",
    ],
    [
      "Can I draw directly in Berryon?",
      "Yes. Draw in Canvas opens a new project with a sketch board. Drawings remain editable and generated images appear alongside the board. Sign in to create and save your project.",
    ],
  ],
  relatedModel: "Explore GPT Image 2.5",
  relatedSketch: "Try Sketch to Image",
  sources: "Model references",
  names: [
    "A sketch becomes a studio photograph",
    "Change the material, keep the design",
    "Place the room before choosing materials",
    "Block out a product advertisement",
  ],
  notes: [
    "The dome, stem, base and cable guide the final lamp.",
    "A second edit replaces the terracotta shade with frosted glass.",
    "The sofa, window and plant determine the room layout.",
    "Color blocks define the bottle, plinth and diagonal light.",
  ],
};

export const gpt25Copy = {
  en,
  "zh-CN": {
    model: {
      title: "GPT Image 2.5：让粗略想法成为完整画面",
      description:
        "使用 GPT Image 2.5 Flare 与 Sunburst 生成和编辑图片。对比草图转实拍与连续编辑，探索摄影、剪纸、黏土和孔版印刷风格，试用文字海报提示词。",
      seoTitle: "GPT Image 2.5 图片生成与编辑工具 | Berryon",
    },
    sketch: {
      title: "画出构图，让想法成为真实画面",
      description:
        "用 AI 将草图变成写实图片。上传手绘稿或打开草图板，描述材质与风格，生成结果后继续修改。",
      seoTitle: "AI 草图生成图片工具 — 手绘草图转实拍效果 | Berryon",
    },
    draw: "在画布中绘制",
    try: "试用示例",
    before: "输入图",
    after: "生成结果",
    compare: "对比输入图与生成结果",
    examples: "从几笔线条开始，保留想法中的细节",
    evidence:
      "Berryon 原创示例，通过 APIMart 使用 GPT Image 2.5 实际生成。1024 × 1024，中等质量。效果随草图和提示词变化。",
    tryInput: "使用这张输入图",
    loaded: "示例已载入，请查看下方提示词。",
    loadFailed: "示例加载失败，请重试。",
    runnerTitle: "试着做出你的版本",
    runnerBody: "上传图片或选择示例，修改提示词后生成。",
    choose: "为下一步选择模型",
    flare: "Flare — 快速探索方向",
    flareBody: "从草图或文字描述开始。本页草图示例默认使用 Flare。",
    sunburst: "Sunburst — 精细调整细节",
    sunburstBody: "使用已有图片，说明要修改的部分。台灯案例更换灯罩材质，并保留周围构图。",
    stepsTitle: "从草图到完整画面",
    steps: [
      "画出轮廓，确定主要物体的位置。简单线条和色块就能开始。",
      "描述最终效果：主体、材质、光线、风格，以及需要保留的内容。",
      "生成后与草图对比，继续修改草图，或在画布中编辑结果图片。",
    ],
    faqTitle: "开始前你可能想了解",
    faqs: [
      [
        "需要会画画吗？",
        "不需要。清晰的轮廓和物体位置比精致的线稿更有帮助，也可以上传纸上草图的照片。",
      ],
      [
        "生成图会与草图完全一致吗？",
        "草图用于引导构图，并非精确几何约束。请检查比例和细节，必要时修改草图或提示词。",
      ],
      [
        "这个页面支持哪些操作？",
        "支持文字和图片输入，生成一张中等质量图片并下载。画布还提供低、高质量、批量生成、有效范围内的自定义尺寸和后续编辑。",
      ],
      [
        "可以直接在 Berryon 里画吗？",
        "可以。“在画布中绘制”会创建带草图板的新项目。草图保持可编辑，生成结果放在画板旁。创建和保存项目需要登录。",
      ],
    ],
    relatedModel: "了解 GPT Image 2.5",
    relatedSketch: "试试草图生成图片",
    sources: "模型参考资料",
    names: [
      "几笔草图，变成产品实拍",
      "改变材质，保留设计",
      "先安排空间，再选择材质",
      "用色块构思商品广告",
    ],
    notes: [
      "灯罩、灯杆、底座与电线共同引导台灯造型。",
      "第二轮编辑将陶土色灯罩改为磨砂玻璃。",
      "沙发、窗户与植物的位置决定房间布局。",
      "色块确定瓶子、台座与斜向光线的位置。",
    ],
  },
  ja: {
    model: {
      title: "GPT Image 2.5：ラフなアイデアを完成した画像へ",
      description:
        "GPT Image 2.5 Flare と Sunburst で画像を生成・編集。スケッチと写真の比較、連続編集、4つのスタイル、文字入りポスターの実例とプロンプトを試せます。",
      seoTitle: "GPT Image 2.5 画像生成・編集ツール | Berryon",
    },
    sketch: {
      title: "構図を描いて、アイデアを画像に",
      description:
        "AI でスケッチをリアルな画像に変換。下絵をアップロードするかスケッチボードを開き、素材やスタイルを指定して仕上げます。",
      seoTitle: "AI スケッチ画像生成 — 下絵をリアルな写真へ | Berryon",
    },
    draw: "Canvas で描く",
    try: "実例を試す",
    before: "入力画像",
    after: "生成結果",
    compare: "入力画像と生成結果を比較",
    examples: "数本の線から、こだわりのある一枚へ",
    evidence:
      "Berryon のオリジナル実例。APIMart 経由の GPT Image 2.5、1024 × 1024、中品質で生成。結果は下絵とプロンプトによって異なります。",
    tryInput: "この入力画像を使う",
    loaded: "実例を読み込みました。下のプロンプトをご確認ください。",
    loadFailed: "実例を読み込めませんでした。もう一度お試しください。",
    runnerTitle: "自分のバージョンを作る",
    runnerBody: "画像をアップロードするか実例を選び、プロンプトを編集して生成します。",
    choose: "次の作業に合うモデルを選ぶ",
    flare: "Flare — 方向性を探る",
    flareBody:
      "スケッチや文章から始められます。このページのスケッチ実例では Flare を使用しています。",
    sunburst: "Sunburst — 細部を調整する",
    sunburstBody:
      "既存の画像に変更内容を指定。ランプの実例では周囲の構図を保ちながらシェードを変更しています。",
    stepsTitle: "スケッチから完成画像まで",
    steps: [
      "輪郭を描き、主な物の位置を決めます。簡単な線と色面で始められます。",
      "被写体、素材、光、スタイル、残したい要素を説明します。",
      "生成結果を下絵と比較し、スケッチの修正や Canvas での画像編集を続けます。",
    ],
    faqTitle: "よくある質問",
    faqs: [
      [
        "絵を描くスキルは必要ですか？",
        "必要ありません。きれいな線よりも明確な輪郭と配置が役立ちます。紙に描いた下絵の写真も使えます。",
      ],
      [
        "下絵と完全に一致しますか？",
        "下絵は構図のガイドであり、厳密な形状制約ではありません。比率や細部を確認し、必要に応じて修正してください。",
      ],
      [
        "このページで何ができますか？",
        "文章や画像から中品質の画像を1枚生成し、ダウンロードできます。Canvas では低・高品質、複数枚生成、有効なカスタム寸法、画像の追加編集も利用できます。",
      ],
      [
        "Berryon で直接描けますか？",
        "はい。「Canvas で描く」からスケッチボード付きの新規プロジェクトを開けます。下絵は編集可能なまま残り、結果は横に追加されます。作成と保存にはログインが必要です。",
      ],
    ],
    relatedModel: "GPT Image 2.5 を見る",
    relatedSketch: "スケッチ画像生成を試す",
    sources: "モデルの参考資料",
    names: [
      "スケッチから商品写真へ",
      "デザインを保って素材を変更",
      "素材の前に部屋を配置",
      "色面で商品広告を構成",
    ],
    notes: [
      "シェード、支柱、台座、コードが形状を導きます。",
      "2回目の編集でシェードをすりガラスに変更。",
      "ソファ、窓、植物の位置で部屋を構成。",
      "色面でボトル、台座、斜めの光を配置。",
    ],
  },
  ko: {
    model: {
      title: "GPT Image 2.5: 거친 아이디어를 완성된 이미지로",
      description:
        "GPT Image 2.5 Flare와 Sunburst로 이미지를 생성하고 편집하세요. 스케치와 사진 비교, 연속 편집, 네 가지 스타일과 글자가 있는 포스터 예시를 확인하고 프롬프트를 사용해 보세요.",
      seoTitle: "GPT Image 2.5 이미지 생성 및 편집 도구 | Berryon",
    },
    sketch: {
      title: "구도를 그리고, 아이디어를 이미지로",
      description:
        "AI로 스케치를 사실적인 이미지로 바꾸세요. 그림을 업로드하거나 스케치 보드를 열어 소재와 스타일을 설명하고 결과를 다듬어 보세요.",
      seoTitle: "AI 스케치 이미지 생성 — 그림을 사실적인 사진으로 | Berryon",
    },
    draw: "Canvas에서 그리기",
    try: "예시 사용하기",
    before: "입력 이미지",
    after: "생성 결과",
    compare: "입력 이미지와 생성 결과 비교",
    examples: "몇 개의 선으로 시작해 중요한 디테일을 살리세요",
    evidence:
      "Berryon이 직접 제작한 예시입니다. APIMart를 통해 GPT Image 2.5, 1024 × 1024, 중간 품질로 생성했습니다. 결과는 그림과 프롬프트에 따라 달라집니다.",
    tryInput: "이 입력 이미지 사용",
    loaded: "예시를 불러왔습니다. 아래 프롬프트를 확인하세요.",
    loadFailed: "예시를 불러오지 못했습니다. 다시 시도하세요.",
    runnerTitle: "나만의 버전 만들기",
    runnerBody: "이미지를 업로드하거나 예시를 선택하고 프롬프트를 수정해 생성하세요.",
    choose: "다음 작업에 맞는 모델 선택",
    flare: "Flare — 방향 탐색",
    flareBody: "스케치나 글로 시작하세요. 이 페이지의 스케치 예시는 Flare를 사용합니다.",
    sunburst: "Sunburst — 세부 조정",
    sunburstBody:
      "기존 이미지에서 바꿀 부분을 설명하세요. 램프 예시는 주변 구도를 유지하며 갓의 소재를 바꿉니다.",
    stepsTitle: "스케치에서 완성 이미지까지",
    steps: [
      "윤곽을 그리고 주요 사물의 위치를 정하세요. 간단한 선과 색면으로 시작할 수 있습니다.",
      "대상, 소재, 조명, 스타일과 유지할 요소를 설명하세요.",
      "생성 결과를 스케치와 비교하고 그림을 수정하거나 Canvas에서 이미지를 편집하세요.",
    ],
    faqTitle: "자주 묻는 질문",
    faqs: [
      [
        "그림 실력이 필요한가요?",
        "아니요. 정교한 선보다 명확한 윤곽과 사물 배치가 중요합니다. 종이에 그린 스케치 사진도 사용할 수 있습니다.",
      ],
      [
        "그림과 정확히 일치하나요?",
        "스케치는 구도를 안내하지만 정확한 기하학적 제약은 아닙니다. 비율과 세부 사항을 확인하고 필요하면 그림이나 프롬프트를 수정하세요.",
      ],
      [
        "이 페이지에서 무엇을 할 수 있나요?",
        "글과 이미지를 입력해 중간 품질 이미지 한 장을 생성하고 다운로드할 수 있습니다. Canvas에서는 낮음·높음 품질, 여러 장 생성, 유효한 맞춤 크기와 후속 편집도 지원합니다.",
      ],
      [
        "Berryon에서 직접 그릴 수 있나요?",
        "네. Canvas에서 그리기를 누르면 스케치 보드가 있는 새 프로젝트가 열립니다. 스케치는 편집 가능하게 유지되고 결과는 옆에 추가됩니다. 프로젝트 생성과 저장에는 로그인이 필요합니다.",
      ],
    ],
    relatedModel: "GPT Image 2.5 살펴보기",
    relatedSketch: "스케치 이미지 생성 사용하기",
    sources: "모델 참고 자료",
    names: [
      "스케치를 제품 사진으로",
      "디자인은 유지하고 소재 변경",
      "소재 선택 전 공간 배치",
      "색면으로 제품 광고 구상",
    ],
    notes: [
      "갓, 기둥, 받침과 전선이 램프 형태를 안내합니다.",
      "두 번째 편집에서 갓을 반투명 유리로 바꿉니다.",
      "소파, 창문, 식물의 위치로 방을 구성합니다.",
      "색면으로 병, 받침대와 사선 빛을 배치합니다.",
    ],
  },
} satisfies Record<MarketingLocale, typeof en>;
