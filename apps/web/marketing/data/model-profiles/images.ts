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
        headline: "Build the shot around materials, light and composition.",
        summary:
          "FLUX.2 Pro is a visual production model; this page uses it for text-to-image generation. Explore product photography and graphic layouts, while reference-led scenes belong in the Berryon canvas.",
        capabilities: [
          {
            title: "Tactile product imagery",
            body: "Describe surface finishes, lens choice and lighting to guide photographic scenes. Use those details to distinguish glass, fabric, ceramic and metal.",
          },
          {
            title: "Compositions with clear instructions",
            body: "Specify short text, its position and a color palette. Structured prompts help organize product advertisements and graphic layouts.",
          },
          {
            title: "Reference-led editing",
            body: "Describe product, subject or style details in text. Use the Berryon canvas for reference inputs or image edits.",
          },
        ],
        limits:
          "This page is text-to-image. Berryon offers FLUX.2 Pro in 1K and 2K; use the Berryon canvas for reference inputs or image edits. Describe the desired result directly, since negative prompts and adjustable generation steps are not supported.",
        ...imageSectionCopy["flux-2"].en,
      },
      "zh-CN": {
        headline: "从材质、光线和构图，搭出你想要的画面。",
        summary:
          "FLUX.2 Pro 将图片生成与编辑能力结合，但此页用于文生图。可探索产品摄影和平面版式；参考图场景和改图请在 Berryon 画布中完成。",
        capabilities: [
          {
            title: "看得见质感的产品图",
            body: "通过表面处理、镜头与光线描述，引导摄影感画面。玻璃、织物、陶瓷和金属可以各有不同的视觉表达。",
          },
          {
            title: "按结构安排画面",
            body: "指定简短文案、文字位置与配色，用清楚的结构组织产品广告和平面版式。",
          },
          {
            title: "用参考图引导编辑",
            body: "用文字描述产品、主体或风格细节；参考输入或改图请进入 Berryon 画布。",
          },
        ],
        limits:
          "此页面是文生图，Berryon 提供 FLUX.2 Pro 的 1K、2K 选项；参考输入或改图请在 Berryon 画布中完成。模型不支持负面提示词和生成步数调节，请直接描述希望得到的结果。",
        ...imageSectionCopy["flux-2"]["zh-CN"],
      },
      ja: {
        headline: "素材、光、構図から、狙った一枚を。",
        summary:
          "FLUX.2 Pro は画像生成と編集の能力を持つモデルですが、このページはテキストから画像を生成します。商品写真やレイアウトを試し、参考画像の編集は Berryon キャンバスで行います。",
        capabilities: [
          {
            title: "質感が伝わる商品画像",
            body: "表面の仕上げ、レンズ、照明を指定して写真らしい表現を目指せます。ガラス、布、陶器、金属の違いを具体的に伝えましょう。",
          },
          {
            title: "構造を伝えてレイアウト",
            body: "短い文言、配置、配色を指定できます。構成を整理したプロンプトは、商品広告やグラフィックの検討に役立ちます。",
          },
          {
            title: "参考画像からシーンを作る",
            body: "商品、被写体、スタイルの細部をテキストで指定します。参考入力や画像編集は Berryon キャンバスで行います。",
          },
        ],
        limits:
          "このページはテキストからの画像生成です。Berryon では FLUX.2 Pro の 1K・2K を選べます。参考入力や画像編集は Berryon キャンバスで行います。ネガティブプロンプトと生成ステップ数の調整には対応しません。",
        ...imageSectionCopy["flux-2"].ja,
      },
      ko: {
        headline: "소재와 조명, 구도로 원하는 장면을 만드세요.",
        summary:
          "FLUX.2 Pro는 이미지 생성과 편집 능력을 결합한 모델이지만 이 페이지는 텍스트 투 이미지에 사용합니다. 제품 사진과 그래픽 레이아웃을 탐색하고 참고 이미지 편집은 Berryon 캔버스에서 진행하세요.",
        capabilities: [
          {
            title: "질감이 느껴지는 제품 이미지",
            body: "표면 마감, 렌즈와 조명을 설명해 사진 같은 장면을 이끌어 보세요. 유리, 천, 도자기와 금속의 차이를 구체적으로 표현할 수 있습니다.",
          },
          {
            title: "구조를 정해 구성하는 화면",
            body: "짧은 문구, 글자 위치와 색상 팔레트를 지정하세요. 구조가 분명한 프롬프트는 제품 광고와 그래픽 레이아웃을 구성하는 데 도움이 됩니다.",
          },
          {
            title: "참고 이미지 기반 편집",
            body: "텍스트로 제품, 피사체와 스타일의 디테일을 설명하세요. 참고 입력이나 이미지 편집은 Berryon 캔버스에서 진행하세요.",
          },
        ],
        limits:
          "이 페이지는 텍스트 투 이미지입니다. Berryon에서 FLUX.2 Pro의 1K·2K를 선택할 수 있으며 참고 입력이나 이미지 편집은 Berryon 캔버스에서 진행합니다. 네거티브 프롬프트와 생성 단계 수 조절은 제공하지 않습니다.",
        ...imageSectionCopy["flux-2"].ko,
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
        headline: "Change the detail. Keep the idea.",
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
