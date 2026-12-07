import { imageSectionCopy } from "./image-sections";
import type { ModelProfile } from "./types";

export const imageProfiles: ModelProfile[] = [
  {
    slug: "nano-banana-pro",
    name: "Nano Banana Pro",
    modelIds: ["nano-banana-pro"],
    relatedSlugs: ["flux-2", "gpt-image-1-5"],
    sources: [
      {
        title: "Google: Introducing Nano Banana Pro",
        href: "https://blog.google/innovation-and-ai/products/nano-banana-pro/",
      },
      {
        title: "Gemini 3 Pro Image model card",
        href: "https://deepmind.google/models/model-cards/gemini-3-pro-image/",
      },
      {
        title: "Google DeepMind: capabilities and limitations",
        href: "https://deepmind.google/models/gemini-image/pro/",
      },
    ],
    copy: {
      en: {
        h1: "Real stills: trail map, bilingual tin, sneaker board, berryon.ai desk.",
        headline: "Real stills: trail map, bilingual tin, sneaker board, berryon.ai desk.",
        summary:
          "Nano Banana Pro brings Google's Gemini 3 Pro Image to text-to-image creation. The four lead stills are real Berryon outputs: a trail map, a bilingual tea tin, an annotated sneaker board, and a desk showing berryon.ai. Use the Berryon canvas for reference-based image edits.",
        seoDescription:
          "Nano Banana Pro brings Google's Gemini 3 Pro Image to text-to-image creation at 1K–4K. See real Berryon stills and open the canvas for reference edits.",
        capabilities: [
          {
            title: "Text that belongs in the design",
            body: "Describe the lettering, placement and exact words for a poster or package. The model can also translate text within an existing design.",
          },
          {
            title: "Information made visual",
            body: "Turn supplied facts and notes into an illustrated guide or diagram. A clear structure helps connect labels, objects and explanatory steps.",
          },
          {
            title: "Control the scene",
            body: "Describe subjects, composition, lighting and focus in text. Use the Berryon canvas for reference inputs or image edits.",
          },
        ],
        limits:
          "This page is text-to-image. Berryon offers 1K, 2K and 4K; use the Berryon canvas for reference inputs or image edits. Supply the facts you want illustrated and check small text, translations and diagrams.",
        ...imageSectionCopy["nano-banana-pro"].en,
      },
      "zh-CN": {
        h1: "真实成片：山径图解、双语茶罐、球鞋标注板、berryon.ai 桌面。",
        headline: "真实成片：山径图解、双语茶罐、球鞋标注板、berryon.ai 桌面。",
        summary:
          "Nano Banana Pro 即 Google 的 Gemini 3 Pro Image。本页是文生图。前四张是 Berryon 真实成片：山径图解、双语茶罐、球鞋标注板，以及屏幕上的 berryon.ai 桌面。参考图改图请在 Berryon 画布中完成。",
        capabilities: [
          {
            title: "让文字融入设计",
            body: "为海报或包装指定文字内容、字体感觉和位置，也可以尝试翻译现有设计中的文字。",
          },
          {
            title: "把信息讲成一张图",
            body: "将提供的事实和笔记整理成图解或步骤说明。明确结构，有助于模型安排标签、主体和信息顺序。",
          },
          {
            title: "按意图调整画面",
            body: "用文字描述主体、构图、光线和焦点；参考输入或改图请进入 Berryon 画布。",
          },
        ],
        limits:
          "此页面是文生图，Berryon 支持 1K、2K、4K；参考输入或改图请在 Berryon 画布中完成。请提供需要呈现的事实信息，此页面不提供实时 Google 搜索，并检查小字、翻译与图解。",
        ...imageSectionCopy["nano-banana-pro"]["zh-CN"],
      },
      ja: {
        h1: "実写：トレイルマップ、二言語缶、スニーカー図解、berryon.ai デスク。",
        headline: "実写：トレイルマップ、二言語缶、スニーカー図解、berryon.ai デスク。",
        summary:
          "Nano Banana Pro は Google の Gemini 3 Pro Image です。このページはテキストから画像を生成します。先頭の四枚は Berryon の実写です：トレイルマップ、二言語缶、スニーカー図解、画面の berryon.ai デスク。参考画像の編集は Berryon キャンバスで行います。",
        seoDescription:
          "Nano Banana Pro（Google Gemini 3 Pro Image）で 1K〜4K のテキスト画像生成。Berryon の実写サンプルを確認でき、参考画像編集はキャンバスで行えます。",
        capabilities: [
          {
            title: "デザインになじむ文字",
            body: "ポスターやパッケージの文字、書体の雰囲気、配置を指定できます。既存デザイン内の文字の翻訳も試せます。",
          },
          {
            title: "情報を図で伝える",
            body: "提供した事実やメモを、図解や手順のイラストにまとめます。構成を明確にすると、ラベルと対象の関係を伝えやすくなります。",
          },
          {
            title: "光と構図を調整",
            body: "被写体、構図、照明、ピントをテキストで指定します。参考入力や画像編集は Berryon キャンバスで行います。",
          },
        ],
        limits:
          "このページはテキストからの画像生成です。Berryon では 1K・2K・4K を選べます。参考入力や画像編集は Berryon キャンバスで行い、図解に使う事実を入力してください。このページではリアルタイムの Google 検索は使えません。",
        ...imageSectionCopy["nano-banana-pro"].ja,
      },
      ko: {
        h1: "실제 스틸: 트레일 맵, 이중언어 틴, 스니커 보드, berryon.ai 책상.",
        headline: "실제 스틸: 트레일 맵, 이중언어 틴, 스니커 보드, berryon.ai 책상.",
        summary:
          "Nano Banana Pro는 Google의 Gemini 3 Pro Image입니다. 이 페이지는 텍스트 투 이미지입니다. 앞의 네 장은 Berryon의 실제 스틸입니다: 트레일 맵, 이중언어 틴, 스니커 보드, 화면에 berryon.ai가 있는 책상. 참고 이미지 편집은 Berryon 캔버스에서 진행합니다.",
        seoDescription:
          "Nano Banana Pro(Google Gemini 3 Pro Image)로 1K–4K 텍스트 이미지를 생성하세요. Berryon 실제 스틸 확인, 참고 편집은 캔버스에서.",
        capabilities: [
          {
            title: "디자인에 어울리는 글자",
            body: "포스터나 패키지에 넣을 문구, 글꼴 느낌과 위치를 지정하세요. 기존 디자인 안의 글자를 번역하는 작업도 시도할 수 있습니다.",
          },
          {
            title: "정보를 그림으로 설명",
            body: "제공한 사실과 메모를 도표나 단계별 설명으로 표현합니다. 구조를 분명히 제시하면 글자와 대상, 정보 순서를 연결하기 쉽습니다.",
          },
          {
            title: "장면을 원하는 방향으로",
            body: "텍스트로 피사체, 구도, 조명과 초점을 설명하세요. 참고 입력이나 이미지 편집은 Berryon 캔버스에서 진행합니다.",
          },
        ],
        limits:
          "이 페이지는 텍스트 투 이미지입니다. Berryon은 1K·2K·4K를 제공하며 참고 입력이나 이미지 편집은 Berryon 캔버스에서 진행합니다. 그림으로 표현할 사실은 직접 제공해 주세요. 이 페이지에서는 실시간 Google 검색을 사용할 수 없습니다.",
        ...imageSectionCopy["nano-banana-pro"].ko,
      },
    },
  },
  {
    slug: "flux-2",
    name: "FLUX.2 Pro",
    layout: "visual",
    modelIds: ["flux-2-pro"],
    relatedSlugs: ["nano-banana-pro", "gpt-image-1-5"],
    sources: [
      { title: "Black Forest Labs: FLUX.2", href: "https://bfl.ai/blog/flux-2" },
      {
        title: "FLUX.2 Pro prompting guide",
        href: "https://docs.bfl.ai/guides/prompting_guide_flux2",
      },
      {
        title: "FLUX.2 latent representation research",
        href: "https://bfl.ai/techblog/representation-comparison/index.html",
      },
      {
        title: "FLUX.2 model and endpoint overview",
        href: "https://docs.bfl.ai/flux_2/flux2_overview",
      },
    ],
    copy: {
      en: {
        h1: "FLUX.2 Pro AI image generator",
        headline: "FLUX.2 Pro AI image generator",
        summary:
          "Text-to-image with FLUX.2 Pro in 1K and 2K. The lead stills are Berryon outputs: night fashion, a court line, a charge plaza, and a dessert card, each showing berryon.ai.",
        seoDescription:
          "Text-to-image with FLUX.2 Pro in 1K and 2K on Berryon. Explore real 16:9 outputs (night fashion, court line, charge plaza, dessert card) or edit in canvas.",
        capabilities: [
          { title: "16:9 stills", body: "The four lead images are 2048×1152 FLUX.2 Pro outputs." },
          { title: "1K or 2K", body: "This page generates from a text prompt at 1K or 2K." },
          {
            title: "Canvas for edits",
            body: "Reference uploads and image edits stay on the Berryon canvas.",
          },
        ],
        limits:
          "Text-to-image only. FLUX.2 Pro is available in 1K and 2K. Edits stay on the Berryon canvas.",
        useCases: [],
        workflow: [],
        faqs: [
          {
            question: "Is this page a FLUX.2 Pro image generator?",
            answer: "Yes. It runs FLUX.2 Pro as text-to-image in 1K or 2K.",
          },
          {
            question: "Do the lead stills show berryon.ai?",
            answer:
              "Yes. Night fashion, the court, the charge plaza, and the dessert card each include berryon.ai.",
          },
        ],
      },
      "zh-CN": {
        h1: "FLUX.2 Pro AI 图片生成器",
        headline: "FLUX.2 Pro AI 图片生成器",
        summary:
          "用 FLUX.2 Pro 做文生图，可选 1K 和 2K。前面四张是 Berryon 成片：夜时装、球场标线、充电广场和甜品立牌，每张都有 berryon.ai。",
        capabilities: [
          { title: "16:9 成片", body: "前四张是 2048×1152 的 FLUX.2 Pro 输出。" },
          { title: "1K 或 2K", body: "此页根据文字提示生成，可选 1K 或 2K。" },
          { title: "改图在画布", body: "参考图上传和改图在 Berryon 画布完成。" },
        ],
        limits: "此页只做文生图。FLUX.2 Pro 可选 1K 和 2K。改图请到 Berryon 画布。",
        useCases: [],
        workflow: [],
        faqs: [
          {
            question: "这个页面是 FLUX.2 Pro 图片生成器吗？",
            answer: "是。这里用 FLUX.2 Pro 做文生图，可选 1K 或 2K。",
          },
          {
            question: "前面的成片有 berryon.ai 吗？",
            answer: "有。夜时装、球场、充电广场和甜品立牌上都有 berryon.ai。",
          },
        ],
      },
      ja: {
        h1: "FLUX.2 Pro AI画像生成",
        headline: "FLUX.2 Pro AI画像生成",
        summary:
          "FLUX.2 Pro のテキストから画像。1K と 2K。先頭の四枚は Berryon の出力で、ナイトファッション、コートの文字、充電広場、デザートカードに berryon.ai が見える。",
        capabilities: [
          { title: "16:9", body: "先頭の四枚は 2048×1152 の FLUX.2 Pro 出力です。" },
          { title: "1K または 2K", body: "このページはテキストから 1K または 2K で生成します。" },
          { title: "編集はキャンバス", body: "参照画像と編集は Berryon キャンバスで行います。" },
        ],
        limits:
          "このページはテキストからの画像生成です。FLUX.2 Pro は 1K と 2K。編集は Berryon キャンバスで。",
        useCases: [],
        workflow: [],
        faqs: [
          {
            question: "このページは FLUX.2 Pro の画像生成ですか？",
            answer: "はい。FLUX.2 Pro でテキストから画像を生成し、1K または 2K を選べます。",
          },
          {
            question: "先頭の画像に berryon.ai はありますか？",
            answer:
              "あります。ファッション、コート、充電広場、デザートの四枚に berryon.ai があります。",
          },
        ],
      },
      ko: {
        h1: "FLUX.2 Pro AI 이미지 생성기",
        headline: "FLUX.2 Pro AI 이미지 생성기",
        summary:
          "FLUX.2 Pro 텍스트 투 이미지. 1K와 2K. 앞의 네 장은 Berryon 결과로, 나이트 패션, 코트 라인, 충전 광장, 디저트 카드에 berryon.ai가 보인다.",
        capabilities: [
          { title: "16:9", body: "앞의 네 장은 2048×1152 FLUX.2 Pro 출력입니다." },
          { title: "1K 또는 2K", body: "이 페이지는 텍스트로 1K 또는 2K를 생성합니다." },
          { title: "편집은 캔버스", body: "참고 이미지와 편집은 Berryon 캔버스에서 합니다." },
        ],
        limits:
          "이 페이지는 텍스트 투 이미지입니다. FLUX.2 Pro는 1K와 2K. 편집은 Berryon 캔버스에서 하세요.",
        useCases: [],
        workflow: [],
        faqs: [
          {
            question: "이 페이지는 FLUX.2 Pro 이미지 생성기인가요?",
            answer: "예. FLUX.2 Pro로 텍스트 투 이미지를 만들며 1K 또는 2K를 고릅니다.",
          },
          {
            question: "앞 스틸에 berryon.ai가 있나요?",
            answer: "있습니다. 패션, 코트, 충전 광장, 디저트 네 장에 berryon.ai가 있습니다.",
          },
        ],
      },
    },
  },
  {
    slug: "gpt-image-1-5",
    name: "GPT Image 1.5",
    modelIds: ["gpt-image-1.5"],
    relatedSlugs: ["nano-banana-pro", "flux-2"],
    sources: [
      {
        title: "OpenAI: The new ChatGPT Images is here",
        href: "https://openai.com/index/new-chatgpt-images-is-here/",
      },
      {
        title: "OpenAI: GPT Image 1.5 prompting guide",
        href: "https://developers.openai.com/cookbook/examples/multimodal/image-gen-1.5-prompting_guide",
      },
    ],
    copy: {
      en: {
        headline: "GPT Image 1.5 follows visual instructions closely.",
        summary:
          "GPT Image 1.5 focuses on visual instructions and preservation. This page is text-to-image; use the Berryon canvas for source-image edits and reference inputs.",
        capabilities: [
          {
            title: "Edits with continuity",
            body: "Describe the product, garment, background, composition and subject in text. Use the Berryon canvas for source-image edits.",
          },
          {
            title: "Words and layout together",
            body: "Place exact short copy into posters or advertisements and describe how elements should be arranged. Review spelling and spacing in the finished image.",
          },
          {
            title: "From drawing to rendered concept",
            body: "Use a drawing to guide proportions, perspective and layout, then describe the materials and light. OpenAI's guide demonstrates this with a drawing-to-landscape pair.",
          },
        ],
        limits:
          "This page is text-to-image. Berryon offers 1K, square/landscape/portrait ratios and quality settings; use the Berryon canvas for reference inputs or image edits. Generated logos are image concepts and editable vector artwork needs a separate design step.",
        ...imageSectionCopy["gpt-image-1-5"].en,
      },
      "zh-CN": {
        headline: "改动细节，保留原本的想法。",
        summary:
          "GPT Image 1.5 着重理解画面指令并保留重要特征。本页是文生图；源图编辑和参考输入请在 Berryon 画布中完成。",
        capabilities: [
          {
            title: "保留关键特征的编辑",
            body: "用文字描述产品、服装、背景、主体与构图；源图编辑请进入 Berryon 画布。",
          },
          {
            title: "同时安排文字与版式",
            body: "在海报或广告中指定简短文案，并描述元素的位置关系。完成后再检查文字拼写与间距。",
          },
          {
            title: "从草图走向概念成图",
            body: "以草图约束比例、透视和布局，再描述材质与光线。OpenAI 的官方指南提供了手绘场景转写实风景的成对示例。",
          },
        ],
        limits:
          "此页面是文生图。Berryon 提供 1K、方形／横向／纵向比例和质量选项；源图编辑和参考输入请在 Berryon 画布中完成。生成的 Logo 是图片概念稿，如需可编辑矢量文件，还需进一步制作。",
        ...imageSectionCopy["gpt-image-1-5"]["zh-CN"],
      },
      ja: {
        headline: "細部を変えて、アイデアはそのままに。",
        summary:
          "GPT Image 1.5 は画像への指示と重要な特徴の保持に強いモデルです。このページはテキストから画像を生成し、元画像の編集や参考入力は Berryon キャンバスで行います。",
        capabilities: [
          {
            title: "つながりを保つ編集",
            body: "商品、服装、背景、被写体、構図をテキストで指定します。元画像の編集は Berryon キャンバスで行います。",
          },
          {
            title: "文字とレイアウトを一緒に",
            body: "ポスターや広告の短い文言を指定し、要素の位置関係も説明できます。仕上がりの綴りや文字間隔は確認しましょう。",
          },
          {
            title: "スケッチから完成イメージへ",
            body: "絵で比率、遠近感、配置を伝え、素材と光を言葉で補います。公式ガイドには手描きの風景を写実的に仕上げる作例があります。",
          },
        ],
        limits:
          "このページはテキストからの画像生成です。Berryon では 1K、正方形・横長・縦長の比率と品質設定を選べます。元画像の編集や参考入力は Berryon キャンバスで行い、生成したロゴは別途ベクター制作してください。",
        ...imageSectionCopy["gpt-image-1-5"].ja,
      },
      ko: {
        headline: "디테일은 바꾸고, 아이디어는 유지하세요.",
        summary:
          "GPT Image 1.5는 시각적 지시와 중요 특징 보존에 중점을 둡니다. 이 페이지는 텍스트 투 이미지이며 원본 이미지 편집과 참고 입력은 Berryon 캔버스에서 진행합니다.",
        capabilities: [
          {
            title: "연속성을 유지하는 편집",
            body: "텍스트로 제품, 의상, 배경, 피사체와 구도를 설명하세요. 원본 이미지 편집은 Berryon 캔버스에서 진행합니다.",
          },
          {
            title: "글자와 레이아웃을 함께",
            body: "포스터나 광고에 넣을 짧은 문구와 요소의 위치 관계를 설명하세요. 완성된 이미지의 철자와 간격은 직접 확인하는 것이 좋습니다.",
          },
          {
            title: "스케치를 완성 이미지로",
            body: "그림으로 비율, 원근감과 배치를 안내하고 소재와 조명을 설명하세요. OpenAI 공식 가이드에는 손그림 풍경을 사실적인 장면으로 바꾸는 예시가 있습니다.",
          },
        ],
        limits:
          "이 페이지는 텍스트 투 이미지입니다. Berryon은 1K, 정사각형·가로형·세로형 비율과 품질 설정을 제공하며 원본 편집과 참고 입력은 Berryon 캔버스에서 진행합니다. 생성된 로고는 이미지 시안이며 벡터 파일은 별도로 제작해야 합니다.",
        ...imageSectionCopy["gpt-image-1-5"].ko,
      },
    },
  },
];
