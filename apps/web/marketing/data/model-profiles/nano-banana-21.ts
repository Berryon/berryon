import type { ModelProfile } from "./types";

export const nanoBanana21Profile: ModelProfile = {
  slug: "nano-banana-2-1",
  name: "Nano Banana 2.1",
  modelIds: ["nano-banana-2.1"],
  relatedSlugs: ["nano-banana-pro", "ideogram-4-5", "flux-3"],
  sources: [
    {
      title: "Nano Banana 2.1 · fal text-to-image API",
      href: "https://fal.ai/models/google/nano-banana-2.1/api",
    },
    {
      title: "Nano Banana 2.1 · fal edit API",
      href: "https://fal.ai/models/google/nano-banana-2.1/edit/api",
    },
  ],
  copy: {
    en: {
      headline: "Keep your subject in view as the scene changes.",
      summary:
        "Nano Banana 2.1 is a separate model from Nano Banana 2 on Berryon. Create images with short, specified text here, or use references in the canvas to direct edits and develop consistent character and product visuals.",
      seoDescription:
        "Nano Banana 2.1 on Berryon (separate from Nano Banana 2): generate 1K–4K images with crisp text, or use up to 14 canvas references for consistent edits.",
      capabilities: [
        {
          title: "Reference-guided edits",
          body: "In the canvas, explain what to change and what to retain. Up to fourteen references can guide a single output; inspect the result against the source.",
        },
        {
          title: "Character and product consistency",
          body: "Use reference images to guide a character's appearance or a product's shape, materials and label across scene variations. Exact preservation is not guaranteed.",
        },
        {
          title: "Typography in the image",
          body: "Quote a short headline and describe its placement, size and hierarchy. Check letters and spacing before publishing.",
        },
      ],
      limits:
        "Each request returns one image at 1K, 2K or 4K. This page accepts text prompts of 3–4,000 characters; reference edits with up to fourteen images are available in the canvas. There is no 0.5K option. Reference-guided editing does not guarantee unchanged pixels or exact text.",
      useCases: [
        {
          title: "Product scene variations",
          body: "Keep a product reference in the canvas while exploring a color or setting change; compare the silhouette, label and lighting with the source.",
        },
        {
          title: "Character visual directions",
          body: "Give character references and a clear scene brief, then review face, clothing and proportions for consistency.",
        },
        {
          title: "Type-led posters",
          body: "Generate a poster with a short quoted headline, a defined palette and deliberate space for copy.",
        },
      ],
      workflow: [
        {
          title: "Describe the result",
          body: "Write the scene and exact short copy. In the canvas, add references and name the details that should remain.",
        },
        {
          title: "Choose size and ratio",
          body: "Select 1K, 2K or 4K and an aspect ratio. The generator shows the current credit quote; every request produces one image.",
        },
        {
          title: "Compare and proofread",
          body: "Check text, product details and character identity before using the image. Refine the prompt when a detail drifts.",
        },
      ],
      faqs: [
        {
          question: "Is this the same model as Nano Banana 2?",
          answer:
            "No. Nano Banana 2.1 and Nano Banana 2 are separate choices in Berryon. You can select either version in the canvas.",
        },
        {
          question: "Can I use reference images here?",
          answer:
            "This page generates from text. Open the Berryon canvas for reference-guided editing with up to fourteen images. Output size and reference count affect the credit quote shown before generation.",
        },
        {
          question: "Can I publish generated text without checking it?",
          answer:
            "No. Review every word and spacing, especially small text, before publishing. A short quoted headline and clear hierarchy make the brief easier to inspect.",
        },
      ],
    },
    "zh-CN": {
      headline: "场景在变，主体仍有参考。",
      summary:
        "Nano Banana 2.1 在 Berryon 中是独立于 Nano Banana 2 的模型。本页可生成带指定短文案的图片；在画布中添加参考图，可引导编辑并探索角色与产品的一致性。",
      capabilities: [
        {
          title: "参考图引导编辑",
          body: "在画布中说明要修改与保留的内容。最多十四张参考图可引导单张输出；完成后请对照源图检查。",
        },
        {
          title: "角色与产品一致性",
          body: "用参考图引导角色外观，或产品的形状、材质与标签，探索不同场景。不能保证所有细节完全不变。",
        },
        {
          title: "图片中的文字排版",
          body: "用引号标出简短标题，并说明位置、字号与层次；发布前检查文字与间距。",
        },
      ],
      limits:
        "每次生成一张图片，可选 1K、2K 或 4K。本页接受 3–4,000 字符的文字提示；最多十四张参考图的编辑请在画布中进行。不提供 0.5K。参考图编辑不保证像素完全不变或文字完全准确。",
      useCases: [
        {
          title: "产品场景变化",
          body: "在画布中以产品图为参考，探索配色或场景变化；对照源图检查轮廓、标签与光线。",
        },
        {
          title: "角色视觉方向",
          body: "提供角色参考图与清楚的场景描述，检查面部、服装和比例的一致性。",
        },
        { title: "文字主导的海报", body: "指定简短标题、配色和文案留白，生成海报构图。" },
      ],
      workflow: [
        {
          title: "描述目标画面",
          body: "写清场景与指定短文案；在画布中加入参考图，并说明需要保留的细节。",
        },
        {
          title: "选择尺寸和画幅",
          body: "选择 1K、2K 或 4K 与画幅，生成器显示当前积分报价；每次只输出一张。",
        },
        {
          title: "对照并校对",
          body: "使用前检查文字、产品细节与角色特征；细节偏移时再调整提示词。",
        },
      ],
      faqs: [
        {
          question: "它和 Nano Banana 2 是同一个模型吗？",
          answer:
            "不是。Nano Banana 2.1 和 Nano Banana 2 是 Berryon 中的两个独立选项，可在画布中选择所需版本。",
        },
        {
          question: "本页可以使用参考图吗？",
          answer:
            "本页仅根据文字生图。最多十四张参考图的编辑请进入 Berryon 画布；尺寸与参考图数量会影响生成前显示的积分报价。",
        },
        {
          question: "生成的文字一定准确吗？",
          answer:
            "不能保证。发布前请逐字检查文字与间距，尤其是小字。用引号标出简短标题并明确层次，更方便校对结果。",
        },
      ],
    },
    ja: {
      headline: "シーンを変えても、被写体を参照しながら。",
      summary:
        "Berryon の Nano Banana 2.1 は Nano Banana 2 とは別のモデルです。このページでは短い指定文字を含む画像を生成でき、キャンバスでは参照画像を使って編集や人物・商品の一貫性を検討できます。",
      capabilities: [
        {
          title: "参照画像に基づく編集",
          body: "キャンバスで変える部分と残す部分を説明します。最大14枚の参照から1枚を生成し、元画像と比較してください。",
        },
        {
          title: "人物と商品の一貫性",
          body: "参照画像で人物の外見や商品の形状・素材・ラベルを指定し、シーンの変化を試します。完全な保持は保証されません。",
        },
        {
          title: "画像内のタイポグラフィ",
          body: "短い見出しを引用符で囲み、位置・大きさ・優先順位を指定します。公開前に文字と間隔を確認してください。",
        },
      ],
      limits:
        "1回につき1枚を1K・2K・4Kで生成します。このページは3〜4,000文字のテキストに対応し、最大14枚の参照を使う編集はキャンバスで行います。0.5K は選べません。元画像のピクセルや文字の完全な保持は保証されません。",
      useCases: [
        {
          title: "商品シーンの展開",
          body: "キャンバスで商品を参照しながら色や背景を変え、輪郭・ラベル・光を元画像と比較します。",
        },
        {
          title: "人物のビジュアル検討",
          body: "人物の参照と明確なシーン指示を用意し、顔・服装・比率の一貫性を確認します。",
        },
        {
          title: "文字が主役のポスター",
          body: "短い指定見出し、配色、文字のための余白を伝えてポスターを生成します。",
        },
      ],
      workflow: [
        {
          title: "目標を説明する",
          body: "シーンと正確な短い文言を書きます。キャンバスでは参照を加え、残す細部を指定します。",
        },
        {
          title: "サイズと比率を選ぶ",
          body: "1K・2K・4Kと比率を選びます。生成前のクレジット見積もりを確認し、1回につき1枚を生成します。",
        },
        {
          title: "比較と校正を行う",
          body: "文字、商品の細部、人物の特徴を確認し、ずれがあれば指示を調整します。",
        },
      ],
      faqs: [
        {
          question: "Nano Banana 2 と同じモデルですか？",
          answer:
            "いいえ。Nano Banana 2.1 と Nano Banana 2 は Berryon の別々の選択肢です。キャンバスで使うバージョンを選べます。",
        },
        {
          question: "このページで参照画像を使えますか？",
          answer:
            "このページはテキストから生成します。最大14枚の参照を使う編集は Berryon キャンバスで行います。サイズと参照枚数によって生成前のクレジット見積もりが変わります。",
        },
        {
          question: "生成した文字は必ず正確ですか？",
          answer:
            "保証されません。公開前に、特に小さな文字の綴りと間隔を確認してください。短い見出しを引用符で示し、優先順位を明確にすると校正しやすくなります。",
        },
      ],
    },
    ko: {
      headline: "장면을 바꾸면서 피사체를 참조하세요.",
      summary:
        "Berryon의 Nano Banana 2.1은 Nano Banana 2와 별도 모델입니다. 이 페이지에서 짧은 지정 문구를 넣은 이미지를 만들거나 캔버스에서 참조 이미지로 편집 방향과 캐릭터·제품의 일관성을 탐색하세요.",
      capabilities: [
        {
          title: "참조 이미지 기반 편집",
          body: "캔버스에서 바꿀 부분과 유지할 부분을 설명하세요. 최대 14장의 참조로 한 장을 생성하며 결과를 원본과 비교해야 합니다.",
        },
        {
          title: "캐릭터와 제품의 일관성",
          body: "참조 이미지로 캐릭터 외형이나 제품의 모양·소재·라벨을 지정하고 다른 장면을 시험하세요. 완전한 보존은 보장되지 않습니다.",
        },
        {
          title: "이미지 속 타이포그래피",
          body: "짧은 제목을 따옴표로 묶고 위치, 크기, 우선순위를 설명하세요. 게시 전 글자와 간격을 확인해야 합니다.",
        },
      ],
      limits:
        "요청마다 1K·2K·4K 이미지 한 장을 생성합니다. 이 페이지는 3~4,000자의 텍스트를 받으며 최대 14장의 참조 편집은 캔버스에서 진행합니다. 0.5K는 제공하지 않습니다. 참조 편집은 픽셀이나 문구의 완전한 보존을 보장하지 않습니다.",
      useCases: [
        {
          title: "제품 장면 변형",
          body: "캔버스에서 제품을 참조하며 색이나 배경을 바꾸고 윤곽, 라벨, 조명을 원본과 비교하세요.",
        },
        {
          title: "캐릭터 시각 방향",
          body: "캐릭터 참조와 명확한 장면 설명을 제공하고 얼굴, 의상, 비율의 일관성을 확인하세요.",
        },
        {
          title: "문구 중심 포스터",
          body: "짧은 지정 제목, 색상과 문구를 위한 여백으로 포스터 구도를 생성하세요.",
        },
      ],
      workflow: [
        {
          title: "원하는 결과 설명",
          body: "장면과 정확한 짧은 문구를 적으세요. 캔버스에서는 참조를 추가하고 유지할 세부 사항을 지정하세요.",
        },
        {
          title: "크기와 비율 선택",
          body: "1K·2K·4K와 비율을 선택하세요. 생성 전 크레딧 견적을 확인하며 요청마다 한 장을 만듭니다.",
        },
        {
          title: "비교 및 교정",
          body: "글자, 제품 세부 사항과 캐릭터 특징을 확인하고 어긋난 부분이 있으면 프롬프트를 수정하세요.",
        },
      ],
      faqs: [
        {
          question: "Nano Banana 2와 같은 모델인가요?",
          answer:
            "아니요. Nano Banana 2.1과 Nano Banana 2는 Berryon의 별도 선택지입니다. 캔버스에서 원하는 버전을 선택할 수 있습니다.",
        },
        {
          question: "이 페이지에서 참조 이미지를 사용할 수 있나요?",
          answer:
            "이 페이지는 텍스트로 생성합니다. 최대 14장의 참조 편집은 Berryon 캔버스에서 진행하세요. 크기와 참조 수에 따라 생성 전 표시되는 크레딧 견적이 달라집니다.",
        },
        {
          question: "생성한 문구는 항상 정확한가요?",
          answer:
            "보장되지 않습니다. 게시 전 특히 작은 글자의 철자와 간격을 확인하세요. 짧은 제목을 따옴표로 묶고 우선순위를 명확하게 지정하면 검수하기 쉽습니다.",
        },
      ],
    },
  },
};
