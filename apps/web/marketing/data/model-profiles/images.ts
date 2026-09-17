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
        headline: "Give your ideas shape, detail and readable words.",
        summary:
          "Nano Banana Pro brings Google's Gemini 3 Pro Image to visual creation. Explore illustrated explainers, multilingual packaging and carefully directed image edits, then refine your composition in the Berryon canvas.",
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
            body: "Use references to guide subjects and composition, or request changes to lighting and focus. State which parts should remain unchanged.",
          },
        ],
        limits:
          "Berryon offers 1K, 2K and 4K. Supply the facts you want illustrated; this page does not offer live Google Search. Check small text, translations and diagrams, and review complex edits for leftover drawing marks or changes to faces.",
        ...imageSectionCopy["nano-banana-pro"].en,
      },
      "zh-CN": {
        headline: "让想法有形状、有细节，也有清楚的文字。",
        summary:
          "Nano Banana Pro 即 Google 的 Gemini 3 Pro Image。它能把信息整理成图解、探索多语言包装，也能根据参考图调整画面与光线。在 Berryon 画布中，把这些方向逐步打磨成自己的设计。",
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
            body: "用参考图引导主体与构图，或改变光线、焦点。说明哪些部分需要保留，可以减少不必要的改动。",
          },
        ],
        limits:
          "Berryon 支持 1K、2K、4K。请提供需要呈现的事实信息；此页面不提供实时 Google 搜索。完成后检查小字、翻译与图解，并留意复杂编辑中的残留线条和人物变化。",
        ...imageSectionCopy["nano-banana-pro"]["zh-CN"],
      },
      ja: {
        headline: "アイデアに形と細部、伝わる文字を。",
        summary:
          "Nano Banana Pro は Google の Gemini 3 Pro Image です。情報を図解にまとめ、多言語のパッケージを考え、参考画像の構図や光を調整できます。Berryon のキャンバスで、イメージを少しずつ自分のデザインへ仕上げましょう。",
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
            body: "参考画像で被写体と構図を示したり、照明やピントの変更を指示したりできます。残したい部分も明記しましょう。",
          },
        ],
        limits:
          "Berryon では 1K・2K・4K を選べます。図解に使う事実は入力してください。このページではリアルタイムの Google 検索は使えません。小さな文字、翻訳、図解を確認し、複雑な編集では描画線の残りや顔の変化にも注意してください。",
        ...imageSectionCopy["nano-banana-pro"].ja,
      },
      ko: {
        headline: "아이디어에 형태와 디테일, 읽히는 글자를 더하세요.",
        summary:
          "Nano Banana Pro는 Google의 Gemini 3 Pro Image입니다. 정보를 인포그래픽으로 정리하고 다국어 패키지를 구상하며, 참고 이미지의 구도와 조명을 조정할 수 있습니다. Berryon 캔버스에서 아이디어를 하나씩 다듬어 보세요.",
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
            body: "참고 이미지로 피사체와 구도를 안내하거나 조명과 초점을 바꿀 수 있습니다. 유지할 부분도 함께 명시하세요.",
          },
        ],
        limits:
          "Berryon은 1K·2K·4K를 제공합니다. 그림으로 표현할 사실은 직접 제공해 주세요. 이 페이지에서는 실시간 Google 검색을 사용할 수 없습니다. 작은 글자, 번역과 도표를 확인하고, 복잡한 편집에서는 남은 선이나 얼굴의 변화도 살펴보세요.",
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
          "FLUX.2 Pro combines image generation and editing in a model designed for visual production. Explore product photography, graphic layouts and reference-led scenes with deliberate control over the details that make a composition work.",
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
            body: "Guide a scene with product, subject or style references. Explain the role of each image and the details you want to preserve.",
          },
        ],
        limits:
          "Berryon offers FLUX.2 Pro in 1K and 2K. Describe the desired result directly, since negative prompts are not supported. Check lettering and brand colors before publishing. Adjustable generation steps are not available for this model.",
        ...imageSectionCopy["flux-2"].en,
      },
      "zh-CN": {
        headline: "从材质、光线和构图，搭出你想要的画面。",
        summary:
          "FLUX.2 Pro 将图片生成与编辑结合，适合探索产品摄影、平面版式和参考图引导的场景。描述材质如何反光、文字放在哪里、主体如何排列，在 Berryon 中把画面中的关键细节逐步确定下来。",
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
            body: "以产品、主体或风格参考引导新场景，说明每张图的用途，以及希望保留的细节。",
          },
        ],
        limits:
          "Berryon 提供 FLUX.2 Pro 的 1K、2K 选项。模型不支持负面提示词，请直接描述希望得到的结果。发布前检查文字与品牌色；此模型不提供生成步数调节。",
        ...imageSectionCopy["flux-2"]["zh-CN"],
      },
      ja: {
        headline: "素材、光、構図から、狙った一枚を。",
        summary:
          "FLUX.2 Pro は画像生成と編集を組み合わせたモデルです。商品写真、グラフィックのレイアウト、参考画像に基づくシーンを検討できます。素材の反射や文字の位置、被写体の配置を伝えて、Berryon で画面を整えましょう。",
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
            body: "商品、被写体、スタイルの参考画像で編集の方向を示します。それぞれの画像の役割と、残したい細部を説明しましょう。",
          },
        ],
        limits:
          "Berryon では FLUX.2 Pro の 1K・2K を選べます。ネガティブプロンプトには対応しないため、希望する結果を直接記述してください。公開前に文字とブランドカラーを確認しましょう。このモデルでは生成ステップ数を調整できません。",
        ...imageSectionCopy["flux-2"].ja,
      },
      ko: {
        headline: "소재와 조명, 구도로 원하는 장면을 만드세요.",
        summary:
          "FLUX.2 Pro는 이미지 생성과 편집을 결합한 모델입니다. 제품 사진, 그래픽 레이아웃과 참고 이미지 기반 장면을 탐색할 수 있습니다. 소재의 반사, 글자의 위치와 피사체 배치를 구체적으로 설명하며 Berryon에서 장면을 다듬어 보세요.",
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
            body: "제품, 피사체나 스타일 참고 자료로 새로운 장면을 안내하세요. 각 이미지의 역할과 유지할 디테일을 설명하면 좋습니다.",
          },
        ],
        limits:
          "Berryon에서 FLUX.2 Pro의 1K·2K를 선택할 수 있습니다. 네거티브 프롬프트를 지원하지 않으므로 원하는 결과를 직접 설명하세요. 게시 전 글자와 브랜드 색상을 확인해 주세요. 이 모델의 생성 단계 수는 조절할 수 없습니다.",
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
          "GPT Image 1.5 focuses on following visual instructions and preserving the important parts of an image. Explore focused photo edits, text-led graphics and sketch-to-render concepts, with room to refine the result in Berryon's canvas.",
        capabilities: [
          {
            title: "Edits with continuity",
            body: "Ask to change a product, garment or background while preserving the composition and subject. Clear preservation instructions help carry key details through edits.",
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
          "Check style, faces and multilingual text before publishing. Berryon offers 1K, square/landscape/portrait ratios and quality settings. Generated logos are image concepts; editable vector artwork needs a separate design step.",
        ...imageSectionCopy["gpt-image-1-5"].en,
      },
      "zh-CN": {
        headline: "改动细节，保留原本的想法。",
        summary:
          "GPT Image 1.5 着重理解画面指令，并在编辑时保留重要特征。你可以尝试局部改图、带文字的广告，以及从草图到真实感概念图的转换，再在 Berryon 画布中继续细化，而不必每次从头描述。",
        capabilities: [
          {
            title: "保留关键特征的编辑",
            body: "修改产品、服装或背景时，说明需要保留的主体与构图。明确保留要求，有助于前后画面保持连贯。",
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
          "发布前检查风格、人物面孔与多语言文字。Berryon 提供 1K、方形／横向／纵向比例和质量选项。生成的 Logo 是图片概念稿，如需可编辑矢量文件，还需进一步制作。",
        ...imageSectionCopy["gpt-image-1-5"]["zh-CN"],
      },
      ja: {
        headline: "細部を変えて、アイデアはそのままに。",
        summary:
          "GPT Image 1.5 は画像への指示を理解し、編集で重要な特徴を保つことに重点を置いたモデルです。部分的な写真編集、文字を含む広告、スケッチからの完成イメージを試し、Berryon のキャンバスでさらに磨けます。",
        capabilities: [
          {
            title: "つながりを保つ編集",
            body: "商品、服装、背景を変更するときは、残したい被写体と構図も指定しましょう。明確な保持条件が編集前後の一貫性を助けます。",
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
          "公開前にスタイル、顔、多言語の文字を確認してください。Berryon では 1K、正方形・横長・縦長の比率と品質設定を選べます。生成したロゴは画像の案です。編集可能なベクターデータは別途制作してください。",
        ...imageSectionCopy["gpt-image-1-5"].ja,
      },
      ko: {
        headline: "디테일은 바꾸고, 아이디어는 유지하세요.",
        summary:
          "GPT Image 1.5는 시각적 지시를 따르고 편집 과정에서 중요한 특징을 보존하는 데 중점을 둡니다. 부분 사진 편집, 글자가 들어간 광고와 스케치 기반 완성 이미지를 탐색한 뒤 Berryon 캔버스에서 더 다듬어 보세요.",
        capabilities: [
          {
            title: "연속성을 유지하는 편집",
            body: "제품, 옷이나 배경을 바꿀 때 유지할 피사체와 구도도 지정하세요. 보존할 조건을 분명히 하면 편집 전후의 연결감을 높이는 데 도움이 됩니다.",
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
          "게시 전 스타일, 인물의 얼굴과 다국어 글자를 확인하세요. Berryon은 1K, 정사각형·가로형·세로형 비율과 품질 설정을 제공합니다. 생성된 로고는 이미지 시안이며, 편집 가능한 벡터 파일은 별도로 제작해야 합니다.",
        ...imageSectionCopy["gpt-image-1-5"].ko,
      },
    },
  },
];
