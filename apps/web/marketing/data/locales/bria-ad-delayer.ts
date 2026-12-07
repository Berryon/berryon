import type { MarketingLocale } from "../../lib/i18n";

type BriaCopy = {
  seoTitle: string;
  description: string;
  eyebrow: string;
  title: string;
  cta: string;
  categoryLink: string;
  compareTitle: string;
  compareBody: string;
  briaSummary: string;
  seedreamSummary: string;
  outputTitle: string;
  outputs: readonly (readonly [string, string])[];
  exampleNames: Record<string, string>;
  exampleNotes: Record<string, string>;
  examplesTitle: string;
  examplesBody: string;
  original: string;
  result: string;
  sourceCredit: string;
  limitsTitle: string;
  limits: readonly string[];
  price: string;
  faqTitle: string;
  faqs: readonly { question: string; answer: string }[];
  sources: string;
};

export const briaAdDelayerCopy: Record<MarketingLocale, BriaCopy> = {
  en: {
    seoTitle: "Bria AD Delayer: Separate Ad Images into Editable Layers | Berryon",
    description:
      "Split a flattened ad into image, text, and design layers with Bria AD Delayer. Inspect layers, edit detected text, and reuse the result in Berryon.",
    eyebrow: "BRIA AD DELAYER · AD CREATIVE EDITING",
    title: "Split a finished ad back into editable layers.",
    cta: "Separate an ad with Bria",
    categoryLink: "Open Image Layer Separator",
    compareTitle: "Choose the model for the next edit.",
    compareBody:
      "Both models are available in the same image layer separator. Choose according to your source and the elements you need to change.",
    briaSummary:
      "For flattened ads: separate products, logos, backgrounds, detected text, and simple design shapes. Useful when the next edit is a headline or an offer.",
    seedreamSummary:
      "For scenes and general imagery: separate subjects, props, and reconstructed backgrounds into transparent image layers. Useful for recomposition and parallax.",
    outputTitle: "An ad has image, text, and design layers.",
    outputs: [
      [
        "Image layers",
        "Inspect isolated products, logos, and background images. Move or download each returned element independently.",
      ],
      [
        "Detected text",
        "Edit recognized copy and adjust its styling. Outline previews preserve the returned letterforms; editable text can use a substitute font.",
      ],
      [
        "Design shapes",
        "Keep supported color fills, gradients, and simple boxes as structured layers instead of merging them into the background.",
      ],
    ],
    exampleNames: {
      "moss-lab-skincare": "Moss Lab botanical skincare",
      "fashion-editorial-cover": "Fashion editorial cover",
      "coco-eve-spring-sale": "Coco & Eve spring sale",
    },
    exampleNotes: {
      "moss-lab-skincare":
        "The headline and portrait are separate layers; the products and botanical scene remain together.",
      "fashion-editorial-cover":
        "Six text layers can be edited. Part of the VOGUE masthead is missing in the model output.",
      "coco-eve-spring-sale":
        "Edit the headline, date and offer copy; the product arrangement remains together.",
    },
    examplesTitle: "Inspect the actual layer output.",
    examplesBody:
      "These reference images were processed by Bria AD Delayer. Select and move layers in the preview to inspect the actual model output.",
    original: "Original ad",
    result: "Interactive layer result",
    sourceCredit: "Reference artwork; layer decomposition by Bria AD Delayer.",
    limitsTitle: "Know what needs a closer look.",
    limits: [
      "Designed for flat ad creatives. Ordinary photos are better suited to the general image-layer workflow.",
      "AI reconstructs a new layer stack. It does not recover your original PSD, hidden objects, or exact source fonts.",
      "Small text, logos, transparency, and overlapping elements need inspection. Editable fonts can differ from the original lettering.",
      "The working image may be resized by the model. Check small extracted elements before using them in high-resolution delivery.",
    ],
    price:
      "40 credits per successful Bria split. The Seedream first-split offer does not apply to Bria.",
    faqTitle: "Before you split an ad",
    faqs: [
      {
        question: "What is Bria AD Delayer?",
        answer:
          "Bria AD Delayer analyzes a flattened advertisement and reconstructs its visual elements as layers. Berryon lets you run it, inspect the output, and continue editing.",
      },
      {
        question: "Can I change the words in the image?",
        answer:
          "When the model recognizes a text layer, you can edit the detected copy. Check recognition and layout before export: fonts are approximated and not every word is guaranteed to be identified.",
      },
      {
        question: "How is it different from Seedream Layerize?",
        answer:
          "Bria focuses on advertisement structure, including text and simple design elements. Seedream is a broader choice for separating scenes, subjects, and props into image layers. Both are available in the same tool.",
      },
      {
        question: "Can I download a Photoshop source file?",
        answer:
          "This workflow provides layer previews, PNG downloads, and a ZIP with layer information. It does not reconstruct or promise an original Photoshop file.",
      },
    ],
    sources: "Model documentation",
  },
  "zh-CN": {
    seoTitle: "Bria AD Delayer：把广告图片拆成可编辑图层 | Berryon",
    description:
      "用 Bria AD Delayer 把广告平图拆成图片、文字和设计元素图层。检查输出、修改识别出的文案，并在 Berryon 继续编辑。",
    eyebrow: "BRIA AD DELAYER · 广告素材编辑",
    title: "把一张完成的广告，重新变成能改的素材。",
    cta: "用 Bria 拆分广告",
    categoryLink: "打开图片分层工具",
    compareTitle: "按下一步要改什么，选择模型。",
    compareBody:
      "两个模型都在同一个图片分层工具里。根据源图类型和要修改的元素选择，再检查实际输出。",
    briaSummary:
      "适合广告平图：分离商品、标志、背景、识别出的文字和简单设计形状。下一步要改标题或优惠文案时，优先试它。",
    seedreamSummary:
      "适合场景和通用图片：把主体、道具和重建背景拆成独立图片层。适合重新构图、挪动物件和制作视差素材。",
    outputTitle: "广告由图片、文字和设计形状组成。",
    outputs: [
      ["图片图层", "检查独立的商品、标志和背景图片。返回的元素可以分别移动或下载。"],
      [
        "识别出的文字",
        "修改识别出的文案及样式。轮廓预览保留返回的字形；切换为可编辑文字时，字体可能被替代。",
      ],
      ["设计形状", "把支持的纯色、渐变和简单矩形保留为结构化图层，便于继续编辑。"],
    ],
    exampleNames: {
      "moss-lab-skincare": "Moss Lab 植萃护肤广告",
      "fashion-editorial-cover": "时尚杂志封面",
      "coco-eve-spring-sale": "Coco & Eve 春季促销",
    },
    exampleNotes: {
      "moss-lab-skincare": "顶部文字和头像已拆开；商品与植物场景仍保留在同一图片层。",
      "fashion-editorial-cover": "可编辑六组文字；模型返回的 VOGUE 刊头存在局部缺损。",
      "coco-eve-spring-sale": "可修改标题、日期和优惠文案；商品组合仍保留在同一图片层。",
    },
    examplesTitle: "直接检查真实拆层结果。",
    examplesBody:
      "这些参考图片经过 Bria AD Delayer 处理。可以在预览里选择、移动图层，直接检查模型的真实输出。",
    original: "原始广告",
    result: "可交互的分层结果",
    sourceCredit: "参考图片；由 Bria AD Delayer 拆层。",
    limitsTitle: "这些地方需要仔细检查。",
    limits: [
      "主要面向已经完成的广告平图。普通照片更适合通用图片分层流程。",
      "AI 重建一套新的图层，不会恢复原 PSD、被遮挡物件的真实原貌或原始字体。",
      "小字、标志、透明区域和重叠元素需要检查。可编辑字体可能和原图字形不同。",
      "模型可能缩小工作图片。用于高分辨率交付前，请检查小元素的实际像素。",
    ],
    price: "Bria 每次成功拆层 40 点数，不适用 Seedream 首次拆层优惠。",
    faqTitle: "拆广告之前",
    faqs: [
      {
        question: "Bria AD Delayer 是什么？",
        answer:
          "Bria AD Delayer 分析一张广告平图，把视觉元素重建为图层。Berryon 提供运行、检查结果和继续编辑的工作流。",
      },
      {
        question: "可以修改图片里的文字吗？",
        answer:
          "模型识别出文字层后，可以修改文案。导出前请检查识别和排版：字体可能近似替代，也不能保证识别每一个字。",
      },
      {
        question: "它和 Seedream Layerize 有什么区别？",
        answer:
          "Bria 偏重广告结构，包括文字和简单设计元素；Seedream 更适合把场景、主体和道具拆成图片层。两个模型都可以在同一工具里选择。",
      },
      {
        question: "可以下载 Photoshop 源文件吗？",
        answer:
          "本流程提供图层预览、PNG 下载，以及附带图层信息的 ZIP。不承诺恢复原始 Photoshop 文件。",
      },
    ],
    sources: "模型文档",
  },
  ja: {
    seoTitle: "Bria AD Delayer：広告画像を編集可能なレイヤーに分解 | Berryon",
    description:
      "Bria AD Delayer で広告画像を画像・テキスト・デザイン要素のレイヤーに分解。結果を確認し、認識された文言を編集して Berryon で再利用できます。",
    eyebrow: "BRIA AD DELAYER · 広告クリエイティブ編集",
    title: "完成した広告を、また編集できる素材へ。",
    cta: "Bria で広告を分解",
    categoryLink: "画像レイヤー分離ツールを開く",
    compareTitle: "次の編集に合わせてモデルを選ぶ。",
    compareBody:
      "同じ画像レイヤー分離ツールで両方のモデルを使えます。元画像と編集したい要素に合わせて選んでください。",
    briaSummary:
      "広告画像向け。商品、ロゴ、背景、認識されたテキスト、シンプルな図形を分離します。見出しやキャンペーン文言を変えたいときに。",
    seedreamSummary:
      "シーンや一般的な画像向け。被写体、小物、再構成された背景を画像レイヤーに分離します。再配置やパララックス素材に。",
    outputTitle: "広告は画像、テキスト、デザイン要素でできています。",
    outputs: [
      [
        "画像レイヤー",
        "商品、ロゴ、背景を個別に確認。返された各要素を移動したり、ダウンロードしたりできます。",
      ],
      [
        "認識されたテキスト",
        "文言とスタイルを編集。アウトライン表示は返された字形を保ちますが、編集可能なテキストでは代替フォントを使う場合があります。",
      ],
      [
        "デザイン図形",
        "対応する単色、グラデーション、シンプルな四角形を構造化レイヤーとして保持します。",
      ],
    ],
    exampleNames: {
      "moss-lab-skincare": "Moss Lab ボタニカルスキンケア",
      "fashion-editorial-cover": "ファッション誌の表紙",
      "coco-eve-spring-sale": "Coco & Eve 春のセール",
    },
    exampleNotes: {
      "moss-lab-skincare":
        "見出しと人物アイコンは別レイヤーです。商品と植物のシーンは一枚の画像として残ります。",
      "fashion-editorial-cover":
        "6 つのテキストレイヤーを編集できます。モデル出力では VOGUE の誌名の一部が欠けています。",
      "coco-eve-spring-sale":
        "見出し、日付、セール文言を編集できます。商品はまとめて一枚の画像として残ります。",
    },
    examplesTitle: "実際のレイヤー出力を確認。",
    examplesBody:
      "これらの参考画像を Bria AD Delayer で処理しました。プレビューでレイヤーを選択・移動し、実際のモデル出力を確認できます。",
    original: "元の広告",
    result: "操作できるレイヤー結果",
    sourceCredit: "参考画像。Bria AD Delayer によるレイヤー分解。",
    limitsTitle: "確認しておきたい点。",
    limits: [
      "完成した広告画像を想定したモデルです。通常の写真には一般的な画像分離をお試しください。",
      "AI が新しいレイヤーを再構成します。元の PSD、隠れた物体の正確な形、元のフォントを復元するものではありません。",
      "小さな文字、ロゴ、透明部分、重なった要素は確認が必要です。編集用フォントは元の字形と異なる場合があります。",
      "モデルが作業画像を縮小する場合があります。高解像度で使う前に小さな要素の画素数を確認してください。",
    ],
    price:
      "Bria の分解成功 1 回につき 40 クレジット。Seedream の初回無料特典は Bria には適用されません。",
    faqTitle: "広告を分解する前に",
    faqs: [
      {
        question: "Bria AD Delayer とは？",
        answer:
          "一枚に統合された広告を解析し、視覚要素をレイヤーとして再構成するモデルです。Berryon で実行、結果確認、編集を続けられます。",
      },
      {
        question: "画像内の文字を変更できますか？",
        answer:
          "テキストレイヤーが認識されれば文言を編集できます。フォントは近似され、すべての文字を認識できるとは限らないため、書き出し前に内容とレイアウトを確認してください。",
      },
      {
        question: "Seedream Layerize との違いは？",
        answer:
          "Bria は文字やシンプルな図形を含む広告構造を重視します。Seedream はシーン、被写体、小物を画像レイヤーに分ける用途に向いています。同じツールで選択できます。",
      },
      {
        question: "Photoshop の元ファイルをダウンロードできますか？",
        answer:
          "レイヤープレビュー、PNG、レイヤー情報付き ZIP を提供します。元の Photoshop ファイルの復元はできません。",
      },
    ],
    sources: "モデルのドキュメント",
  },
  ko: {
    seoTitle: "Bria AD Delayer: 광고 이미지를 편집 가능한 레이어로 | Berryon",
    description:
      "Bria AD Delayer로 광고 이미지를 이미지, 텍스트, 디자인 레이어로 분리하세요. 결과를 확인하고 인식된 문구를 수정해 Berryon에서 재사용할 수 있습니다.",
    eyebrow: "BRIA AD DELAYER · 광고 소재 편집",
    title: "완성된 광고를 다시 편집 가능한 소재로.",
    cta: "Bria로 광고 분리",
    categoryLink: "이미지 레이어 분리 도구 열기",
    compareTitle: "다음 편집에 맞는 모델을 선택하세요.",
    compareBody:
      "같은 이미지 레이어 분리 도구에서 두 모델을 사용할 수 있습니다. 원본 유형과 변경할 요소에 맞춰 선택하세요.",
    briaSummary:
      "광고 이미지에 적합합니다. 상품, 로고, 배경, 인식된 텍스트와 간단한 도형을 분리합니다. 제목이나 할인 문구를 바꿀 때 먼저 사용해 보세요.",
    seedreamSummary:
      "장면과 일반 이미지에 적합합니다. 피사체, 소품과 재구성된 배경을 이미지 레이어로 분리해 재배치나 시차 효과에 활용할 수 있습니다.",
    outputTitle: "광고는 이미지, 텍스트, 디자인 요소로 이루어져 있습니다.",
    outputs: [
      [
        "이미지 레이어",
        "분리된 상품, 로고와 배경을 확인하세요. 반환된 요소를 각각 이동하거나 다운로드할 수 있습니다.",
      ],
      [
        "인식된 텍스트",
        "인식된 문구와 스타일을 편집하세요. 윤곽선 미리보기는 반환된 글자 모양을 유지하지만 편집 가능한 텍스트는 대체 글꼴을 사용할 수 있습니다.",
      ],
      ["디자인 도형", "지원되는 단색, 그라데이션과 간단한 사각형을 구조화된 레이어로 유지합니다."],
    ],
    exampleNames: {
      "moss-lab-skincare": "Moss Lab 보태니컬 스킨케어",
      "fashion-editorial-cover": "패션 매거진 표지",
      "coco-eve-spring-sale": "Coco & Eve 봄 세일",
    },
    exampleNotes: {
      "moss-lab-skincare":
        "상단 문구와 프로필 사진은 분리되며, 상품과 식물 장면은 하나의 이미지로 유지됩니다.",
      "fashion-editorial-cover":
        "텍스트 레이어 6개를 편집할 수 있습니다. 모델 결과에서 VOGUE 제호 일부가 누락되었습니다.",
      "coco-eve-spring-sale":
        "제목, 날짜와 할인 문구를 편집할 수 있습니다. 상품 구성은 하나의 이미지로 유지됩니다.",
    },
    examplesTitle: "실제 레이어 결과를 확인하세요.",
    examplesBody:
      "이 참고 이미지를 Bria AD Delayer로 처리했습니다. 미리보기에서 레이어를 선택하고 이동하며 실제 모델 출력을 확인하세요.",
    original: "원본 광고",
    result: "인터랙티브 레이어 결과",
    sourceCredit: "참고 이미지. Bria AD Delayer로 레이어를 분리했습니다.",
    limitsTitle: "꼼꼼히 확인할 부분.",
    limits: [
      "완성된 광고 이미지에 맞춰 설계되었습니다. 일반 사진에는 범용 이미지 분리를 권장합니다.",
      "AI가 새로운 레이어를 재구성합니다. 원본 PSD, 가려진 물체의 정확한 모습이나 원본 글꼴을 복구하지 않습니다.",
      "작은 글자, 로고, 투명 영역과 겹친 요소를 확인하세요. 편집용 글꼴이 원래 글자 모양과 다를 수 있습니다.",
      "모델이 작업 이미지를 축소할 수 있습니다. 고해상도로 사용하기 전에 작은 요소의 실제 픽셀 수를 확인하세요.",
    ],
    price:
      "Bria 분리 성공 1회당 40크레딧. Seedream의 첫 분리 무료 혜택은 Bria에 적용되지 않습니다.",
    faqTitle: "광고를 분리하기 전에",
    faqs: [
      {
        question: "Bria AD Delayer란 무엇인가요?",
        answer:
          "하나로 합쳐진 광고를 분석해 시각 요소를 레이어로 재구성하는 모델입니다. Berryon에서 실행하고 결과를 확인한 뒤 편집을 이어갈 수 있습니다.",
      },
      {
        question: "이미지의 문구를 바꿀 수 있나요?",
        answer:
          "텍스트 레이어가 인식되면 문구를 편집할 수 있습니다. 글꼴은 근사치이며 모든 글자의 인식을 보장하지 않으므로 내보내기 전에 내용과 배치를 확인하세요.",
      },
      {
        question: "Seedream Layerize와 어떻게 다른가요?",
        answer:
          "Bria는 텍스트와 간단한 도형을 포함한 광고 구조에 집중합니다. Seedream은 장면, 피사체와 소품을 이미지 레이어로 나누는 데 적합합니다. 같은 도구에서 선택할 수 있습니다.",
      },
      {
        question: "Photoshop 원본 파일을 다운로드할 수 있나요?",
        answer:
          "레이어 미리보기, PNG 다운로드와 레이어 정보가 담긴 ZIP을 제공합니다. 원본 Photoshop 파일 복구는 제공하지 않습니다.",
      },
    ],
    sources: "모델 문서",
  },
};
