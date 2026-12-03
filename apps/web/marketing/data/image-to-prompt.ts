import type { MarketingLocale } from "../lib/i18n";

export const imageToPromptExamples = [
  {
    id: "product",
    source: "/image-to-prompt/product-source.webp",
    remix: "/image-to-prompt/product-remix.webp",
    width: 1200,
    height: 800,
  },
  {
    id: "fashion",
    source: "/image-to-prompt/fashion-source.webp",
    remix: "/image-to-prompt/fashion-remix.webp",
    width: 900,
    height: 1125,
  },
  {
    id: "poster",
    source: "/image-to-prompt/poster-source.webp",
    remix: "/image-to-prompt/poster-remix.webp",
    width: 900,
    height: 1125,
  },
] as const;

type ImageToPromptExampleId = (typeof imageToPromptExamples)[number]["id"];

export type ImageToPromptCopy = {
  analyze: string;
  analyzing: string;
  canvas: string;
  copy: string;
  copyUnavailable: string;
  copied: string;
  credit: string;
  description: string;
  dropHint: string;
  emptyExample: string;
  exampleItems: Record<
    ImageToPromptExampleId,
    { title: string; change: string; sourceAlt: string; remixAlt: string }
  >;
  examples: string;
  examplesHint: string;
  fields: Record<
    | "composition"
    | "environment"
    | "lighting"
    | "mood"
    | "palette"
    | "style"
    | "subject"
    | "technical",
    string
  >;
  inferred: string;
  inferredHint: string;
  howItWorks: string;
  steps: readonly { title: string; body: string }[];
  faqTitle: string;
  faqs: readonly { question: string; answer: string }[];
  observed: string;
  observedHint: string;
  prompt: string;
  promptHint: string;
  subscription: string;
  insufficientCredits: string;
  remove: string;
  remixLabel: string;
  seoDescription: string;
  seoTitle: string;
  subtitle: string;
  sourceLabel: string;
  title: string;
  upload: string;
  uploadHint: string;
  uploadRequired: string;
};

export const imageToPromptCopy: Record<MarketingLocale, ImageToPromptCopy> = {
  en: {
    analyze: "Analyze image",
    analyzing: "Analyzing…",
    canvas: "Use prompt in Canvas",
    copy: "Copy",
    copyUnavailable: "Copy is unavailable in this browser.",
    copied: "Copied",
    credit: "1 credit per analysis",
    description:
      "Turn visible image details into an editable creative brief. It does not recover the original prompt.",
    dropHint: "Drop a PNG, JPG, or WebP here",
    emptyExample: "Public examples will appear here once their source images are published.",
    exampleItems: {
      product: {
        title: "Product campaign lighting",
        change: "Keep the scene and change only the lighting palette.",
        sourceAlt: "Blue and orange sports bottle campaign source image",
        remixAlt: "Same sports bottle campaign remixed with magenta and lime lighting",
      },
      fashion: {
        title: "Editorial time of day",
        change: "Preserve styling and composition while shifting to golden hour.",
        sourceAlt: "Fashion editorial in a mint concrete stairwell under overcast light",
        remixAlt: "Same fashion editorial remixed with warm golden-hour light",
      },
      poster: {
        title: "Poster palette control",
        change: "Preserve geometry and print texture while replacing the palette.",
        sourceAlt: "Textured geometric screen-print poster in yellow blue and red",
        remixAlt: "Same poster remixed in lavender forest green and coral",
      },
    },
    examples: "What an editable prompt can control",
    examplesHint:
      "Manually art-directed studies showing useful prompt controls, not exact reproductions made by this analyzer.",
    fields: {
      composition: "Composition",
      environment: "Environment",
      lighting: "Lighting",
      mood: "Mood",
      palette: "Palette",
      style: "Style",
      subject: "Subject",
      technical: "Technical",
    },
    inferred: "Creative inference",
    inferredHint: "Useful interpretation, not a fact recovered from the image.",
    howItWorks: "Turn an image into a prompt in three steps",
    steps: [
      { title: "Upload", body: "Choose one PNG, JPG, or WebP image up to 20 MB." },
      {
        title: "Review",
        body: "Berryon Agent separates visible observations from creative interpretation.",
      },
      {
        title: "Edit and create",
        body: "Refine the prompt draft, copy it, or continue with it in Canvas.",
      },
    ],
    faqTitle: "Image to prompt questions",
    faqs: [
      {
        question: "Can this recover the exact original prompt?",
        answer:
          "No. An image does not contain its hidden generation prompt. Berryon creates a new, editable prompt from visible details and clearly labeled interpretation.",
      },
      {
        question: "What does the image analysis include?",
        answer:
          "The result separates subject, environment, composition, lighting, and palette from inferred mood, style, and technical cues.",
      },
      {
        question: "How much does one analysis cost?",
        answer:
          "Each successful image analysis uses 1 Berryon credit. Failed analyses are not charged.",
      },
    ],
    observed: "Visible observations",
    observedHint: "What can be directly seen in the uploaded image.",
    prompt: "Editable prompt draft",
    promptHint: "Adjust this draft before taking it into Canvas.",
    subscription: "Review subscription plans",
    insufficientCredits: "This analysis needs available credits.",
    remove: "Remove image",
    remixLabel: "Controlled remix",
    seoDescription:
      "Analyze an image into structured visual observations and an editable AI image prompt draft. Separate visible facts from style cues, then remix in Canvas.",
    seoTitle: "Image to Prompt — Analyze an Image into an Editable Prompt | Berryon",
    subtitle: "Image analysis for creative direction",
    sourceLabel: "Source",
    title: "Image to prompt, with the uncertainty left visible.",
    upload: "Upload image",
    uploadHint: "PNG, JPG, or WebP · up to 20 MB",
    uploadRequired: "Upload an image before starting analysis.",
  },
  "zh-CN": {
    analyze: "分析图片",
    analyzing: "正在分析…",
    canvas: "在画布中使用提示词",
    copy: "复制",
    copyUnavailable: "此浏览器无法复制。",
    copied: "已复制",
    credit: "每次分析 1 积分",
    description: "把可见的图片细节转成可编辑的创作简报；它不会还原原始提示词。",
    dropHint: "将 PNG、JPG 或 WebP 拖到这里",
    emptyExample: "示例源图发布后会显示在这里。",
    exampleItems: {
      product: {
        title: "商品广告光线",
        change: "保留场景，只改变光线与色彩气氛。",
        sourceAlt: "蓝橙配色的运动水瓶广告源图",
        remixAlt: "同一水瓶广告改成洋红与酸绿色光线",
      },
      fashion: {
        title: "时尚编辑的时间感",
        change: "保留造型和构图，只把阴天改成黄金时刻。",
        sourceAlt: "薄荷色混凝土楼梯间里的阴天时尚编辑照",
        remixAlt: "同一时尚编辑照改成温暖的黄金时刻光线",
      },
      poster: {
        title: "海报配色控制",
        change: "保留几何结构和印刷质感，只替换配色。",
        sourceAlt: "黄蓝红配色的几何丝网印刷海报",
        remixAlt: "同一海报改成淡紫、森林绿和珊瑚色",
      },
    },
    examples: "可编辑提示词可以控制什么",
    examplesHint:
      "以下是人工设定的创作方向示例，用于说明提示词控制维度，并非本分析器的精确复现结果。",
    fields: {
      composition: "构图",
      environment: "环境",
      lighting: "光线",
      mood: "氛围",
      palette: "色彩",
      style: "风格",
      subject: "主体",
      technical: "技术细节",
    },
    inferred: "创作推断",
    inferredHint: "这是有用的解释，不是从图片中恢复的事实。",
    howItWorks: "三步把图片转成提示词",
    steps: [
      { title: "上传", body: "选择一张不超过 20 MB 的 PNG、JPG 或 WebP 图片。" },
      { title: "检查", body: "Berryon Agent 会把可见事实与创作推断分开呈现。" },
      { title: "编辑并创作", body: "修改提示词草稿，然后复制或带入画布继续创作。" },
    ],
    faqTitle: "图片转提示词常见问题",
    faqs: [
      {
        question: "它能还原图片的原始提示词吗？",
        answer:
          "不能。图片不包含隐藏的生成提示词。Berryon 会根据可见细节和明确标注的推断，重新生成一份可编辑提示词。",
      },
      {
        question: "图片分析包含哪些内容？",
        answer: "结果会把主体、环境、构图、光线和色彩，与推断出的氛围、风格和技术特征分开呈现。",
      },
      {
        question: "每次分析消耗多少积分？",
        answer: "每次成功分析消耗 1 个 Berryon 积分；分析失败不扣积分。",
      },
    ],
    observed: "可观察事实",
    observedHint: "可直接从上传图片中看见的内容。",
    prompt: "可编辑的提示词草稿",
    promptHint: "带入画布前可继续修改这个草稿。",
    subscription: "查看订阅方案",
    insufficientCredits: "此分析需要可用积分。",
    remove: "移除图片",
    remixLabel: "受控变化",
    seoDescription:
      "在线图片分析提示词与图转提示词工具：上传一张照片即可反推 AI 提示词草稿，区分画面观察事实与风格推断，支持编辑复制或直接带入画布继续生成。",
    seoTitle: "图片转提示词：把图片分析成可编辑提示词 | Berryon",
    subtitle: "用于创作方向的图片分析",
    sourceLabel: "源图",
    title: "图片转提示词，也把不确定性说清楚。",
    upload: "上传图片",
    uploadHint: "PNG、JPG 或 WebP · 最大 20 MB",
    uploadRequired: "请先上传一张图片再开始分析。",
  },
  ja: {
    analyze: "画像を分析",
    analyzing: "分析中…",
    canvas: "Canvas でプロンプトを使う",
    copy: "コピー",
    copyUnavailable: "このブラウザではコピーできません。",
    copied: "コピーしました",
    credit: "分析 1 回につき 1 クレジット",
    description:
      "見える画像の情報を編集できる制作ブリーフにします。元のプロンプトを復元するものではありません。",
    dropHint: "PNG、JPG、WebP をここにドロップ",
    emptyExample: "公開用のソース画像が公開されると、ここに例が表示されます。",
    exampleItems: {
      product: {
        title: "商品キャンペーンの照明",
        change: "構図を保ち、照明のカラーパレットだけを変更します。",
        sourceAlt: "青とオレンジのスポーツボトル広告の元画像",
        remixAlt: "同じ広告をマゼンタとライムの照明に変更した画像",
      },
      fashion: {
        title: "ファッション写真の時間帯",
        change: "スタイリングと構図を保ち、光だけを夕方に変えます。",
        sourceAlt: "曇天のミント色階段で撮影したファッション写真",
        remixAlt: "同じ写真を暖かなゴールデンアワーに変更した画像",
      },
      poster: {
        title: "ポスターの配色制御",
        change: "形と印刷質感を保ち、配色だけを置き換えます。",
        sourceAlt: "黄、青、赤の幾何学的なスクリーン印刷ポスター",
        remixAlt: "同じポスターをラベンダー、深緑、コーラルに変更した画像",
      },
    },
    examples: "編集可能なプロンプトで制御できること",
    examplesHint:
      "プロンプトの制御軸を示すために手動で制作した作例です。この分析ツールによる正確な再現結果ではありません。",
    fields: {
      composition: "構図",
      environment: "環境",
      lighting: "ライティング",
      mood: "ムード",
      palette: "パレット",
      style: "スタイル",
      subject: "被写体",
      technical: "技術的要素",
    },
    inferred: "クリエイティブな推定",
    inferredHint: "画像から復元した事実ではなく、役立つ解釈です。",
    howItWorks: "3 ステップで画像をプロンプトに変換",
    steps: [
      { title: "アップロード", body: "20 MB までの PNG、JPG、WebP を 1 枚選びます。" },
      {
        title: "確認",
        body: "Berryon Agent が見える事実とクリエイティブな推定を分けて表示します。",
      },
      {
        title: "編集して制作",
        body: "下書きを調整し、コピーするか Canvas で続きを制作します。",
      },
    ],
    faqTitle: "画像からプロンプトへのよくある質問",
    faqs: [
      {
        question: "元のプロンプトを正確に復元できますか？",
        answer:
          "できません。画像に元の生成プロンプトは保存されていません。Berryon は見える情報と明示した推定から、新しい編集可能なプロンプトを作ります。",
      },
      {
        question: "画像分析には何が含まれますか？",
        answer:
          "被写体、環境、構図、照明、色と、推定したムード、スタイル、技術的特徴を分けて表示します。",
      },
      {
        question: "分析 1 回の料金はいくらですか？",
        answer: "分析に成功した場合は Berryon クレジットを 1 消費し、失敗時は消費しません。",
      },
    ],
    observed: "観察できる事実",
    observedHint: "アップロード画像から直接確認できる内容です。",
    prompt: "編集可能なプロンプト下書き",
    promptHint: "Canvas に送る前にこの下書きを調整できます。",
    subscription: "サブスクリプションを見る",
    insufficientCredits: "この分析には利用可能なクレジットが必要です。",
    remove: "画像を削除",
    remixLabel: "制御したリミックス",
    seoDescription:
      "画像から AI プロンプトを自動分析・生成。被写体や構図、光など見える事実とスタイル推定を分けて整理し、編集可能なプロンプト下書きを Canvas で活用できます。",
    seoTitle: "Image to Prompt — 画像を編集可能なプロンプトに分析 | Berryon",
    subtitle: "クリエイティブディレクションのための画像分析",
    sourceLabel: "元画像",
    title: "画像からプロンプトへ。不確かさも見えるままに。",
    upload: "画像をアップロード",
    uploadHint: "PNG、JPG、WebP · 20 MB まで",
    uploadRequired: "分析を始める前に画像をアップロードしてください。",
  },
  ko: {
    analyze: "이미지 분석",
    analyzing: "분석 중…",
    canvas: "Canvas에서 프롬프트 사용",
    copy: "복사",
    copyUnavailable: "이 브라우저에서는 복사할 수 없습니다.",
    copied: "복사됨",
    credit: "분석 1회당 1크레딧",
    description:
      "보이는 이미지 정보를 편집 가능한 크리에이티브 브리프로 바꿉니다. 원래 프롬프트를 복원하지는 않습니다.",
    dropHint: "PNG, JPG 또는 WebP를 여기에 놓으세요",
    emptyExample: "공개 소스 이미지가 발행되면 예시가 여기에 나타납니다.",
    exampleItems: {
      product: {
        title: "제품 캠페인 조명",
        change: "장면은 유지하고 조명 팔레트만 바꿉니다.",
        sourceAlt: "파랑과 주황 스포츠 물병 캠페인 원본 이미지",
        remixAlt: "같은 캠페인을 마젠타와 라임 조명으로 바꾼 이미지",
      },
      fashion: {
        title: "패션 화보의 시간대",
        change: "스타일링과 구도는 유지하고 빛만 골든아워로 바꿉니다.",
        sourceAlt: "흐린 날 민트색 계단에서 촬영한 패션 화보",
        remixAlt: "같은 화보를 따뜻한 골든아워 조명으로 바꾼 이미지",
      },
      poster: {
        title: "포스터 팔레트 제어",
        change: "기하학과 인쇄 질감은 유지하고 색상만 교체합니다.",
        sourceAlt: "노랑 파랑 빨강의 기하학적 스크린 프린트 포스터",
        remixAlt: "같은 포스터를 라벤더 짙은 초록 코랄로 바꾼 이미지",
      },
    },
    examples: "편집 가능한 프롬프트로 제어할 수 있는 것",
    examplesHint:
      "프롬프트 제어 요소를 보여주기 위해 수동으로 제작한 예시이며, 이 분석기의 정확한 재현 결과가 아닙니다.",
    fields: {
      composition: "구도",
      environment: "환경",
      lighting: "조명",
      mood: "분위기",
      palette: "팔레트",
      style: "스타일",
      subject: "피사체",
      technical: "기술 요소",
    },
    inferred: "크리에이티브 추론",
    inferredHint: "이미지에서 복원한 사실이 아니라 유용한 해석입니다.",
    howItWorks: "세 단계로 이미지를 프롬프트로 변환",
    steps: [
      { title: "업로드", body: "20MB 이하의 PNG, JPG 또는 WebP 이미지 한 장을 선택하세요." },
      {
        title: "검토",
        body: "Berryon Agent가 눈에 보이는 사실과 창의적 추론을 구분해 보여줍니다.",
      },
      {
        title: "편집 및 제작",
        body: "프롬프트 초안을 다듬고 복사하거나 Canvas에서 이어서 제작하세요.",
      },
    ],
    faqTitle: "이미지 프롬프트 변환 자주 묻는 질문",
    faqs: [
      {
        question: "원래 프롬프트를 정확히 복원할 수 있나요?",
        answer:
          "아니요. 이미지에는 숨겨진 생성 프롬프트가 들어 있지 않습니다. Berryon은 보이는 정보와 명확히 표시한 추론으로 새로운 편집 가능한 프롬프트를 만듭니다.",
      },
      {
        question: "이미지 분석에는 무엇이 포함되나요?",
        answer:
          "피사체, 환경, 구도, 조명, 색상과 추론된 분위기, 스타일, 기술적 특징을 구분해 보여줍니다.",
      },
      {
        question: "분석 한 번에 얼마가 드나요?",
        answer:
          "성공한 이미지 분석은 Berryon 크레딧 1개를 사용하며 실패한 분석은 차감되지 않습니다.",
      },
    ],
    observed: "관찰 가능한 사실",
    observedHint: "업로드한 이미지에서 직접 볼 수 있는 내용입니다.",
    prompt: "편집 가능한 프롬프트 초안",
    promptHint: "Canvas로 가져가기 전에 이 초안을 조정하세요.",
    subscription: "구독 플랜 보기",
    insufficientCredits: "이 분석에는 사용 가능한 크레딧이 필요합니다.",
    remove: "이미지 제거",
    remixLabel: "제어된 리믹스",
    seoDescription:
      "이미지를 분석해 편집 가능한 시각 관찰 항목과 재사용 가능한 AI 이미지 프롬프트 초안을 만듭니다. 구도·조명·스타일 단서를 정리해 Canvas에서 바로 활용하세요.",
    seoTitle: "Image to Prompt — 이미지를 편집 가능한 프롬프트로 분석 | Berryon",
    subtitle: "크리에이티브 디렉션을 위한 이미지 분석",
    sourceLabel: "원본",
    title: "이미지를 프롬프트로, 불확실성은 그대로 보이게.",
    upload: "이미지 업로드",
    uploadHint: "PNG, JPG 또는 WebP · 최대 20MB",
    uploadRequired: "분석을 시작하기 전에 이미지를 업로드하세요.",
  },
};
