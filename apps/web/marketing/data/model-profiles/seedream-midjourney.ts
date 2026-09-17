import { seedreamMidjourneySectionCopy } from "./seedream-midjourney-sections";
import type { ModelProfile } from "./types";

export const seedreamMidjourneyProfiles: ModelProfile[] = [
  {
    slug: "seedream-4-5",
    name: "Seedream 4.5",
    modelIds: ["seedream-4.5"],
    relatedSlugs: ["seedream-5-lite", "seedream-5-pro"],
    sources: [
      { title: "Seedream 4.5 · ByteDance Seed", href: "https://seed.bytedance.com/en/seedream4_5" },
      {
        title: "Seedream 4.0 technical report · family background",
        href: "https://arxiv.org/abs/2509.20427",
      },
    ],
    copy: {
      en: {
        headline: "Keep the subject. Rework the visual.",
        summary:
          "Seedream 4.5 focuses on reference fidelity, multi-image editing and readable design layouts. Explore product visuals, material changes and editorial posters.",
        capabilities: [
          {
            title: "Reference-aware edits",
            body: "Change a scene or material while asking to preserve the subject, pose and lighting relationships.",
          },
          {
            title: "Multiple references, one composition",
            body: "Combine subjects and visual elements from separate references with explicit placement instructions.",
          },
          {
            title: "Posters with a clear hierarchy",
            body: "Build layouts around a headline, supporting copy and product image. Review small text before publishing.",
          },
        ],
        limits:
          "Berryon offers 2K output with up to four images per request. Compare important details against your reference and proofread the text before publishing.",
        ...seedreamMidjourneySectionCopy["seedream-4-5"].en,
      },
      "zh-CN": {
        headline: "保留主体，重新设计画面。",
        summary:
          "Seedream 4.5 注重参考图细节、多图编辑与清晰排版，适合探索产品视觉、材质替换和编辑风格海报。",
        capabilities: [
          {
            title: "围绕参考图修改",
            body: "更换场景或材质时，可明确要求保留主体、姿态和光线关系。",
          },
          {
            title: "把多张参考图组成一幅画面",
            body: "从不同参考图提取主体与视觉元素，再通过位置说明安排构图。",
          },
          {
            title: "有层次的海报排版",
            body: "围绕标题、辅助文案和产品图组织版面，发布前仍需检查小字。",
          },
        ],
        limits:
          "Berryon 支持 2K，每次最多生成四张。发布前对照参考图检查关键细节，并校对画面中的文字。",
        ...seedreamMidjourneySectionCopy["seedream-4-5"]["zh-CN"],
      },
      ja: {
        headline: "被写体を残し、ビジュアルを作り直す。",
        summary:
          "Seedream 4.5 は参照画像の再現、複数画像の編集、読みやすいレイアウトを重視。商品ビジュアル、素材変更、ポスター制作に活用できます。",
        capabilities: [
          {
            title: "参照画像を生かした編集",
            body: "背景や素材を変えながら、被写体、ポーズ、光の関係を保つよう指示できます。",
          },
          {
            title: "複数の参照を一つの構図へ",
            body: "別々の画像から被写体や要素を組み合わせ、配置を具体的に指定します。",
          },
          {
            title: "情報の優先順位が伝わるポスター",
            body: "見出し、説明、商品画像を整理したレイアウトを作成。公開前に小さな文字も確認してください。",
          },
        ],
        limits:
          "Berryon では 2K、1 回につき最大 4 枚を生成できます。公開前に参照画像と重要な細部を見比べ、文字を校正してください。",
        ...seedreamMidjourneySectionCopy["seedream-4-5"].ja,
      },
      ko: {
        headline: "피사체는 유지하고, 장면은 새롭게.",
        summary:
          "Seedream 4.5는 참조 이미지의 세부 표현, 여러 이미지 편집, 읽기 쉬운 레이아웃에 중점을 둡니다. 제품 비주얼, 소재 변경, 포스터를 탐색해 보세요.",
        capabilities: [
          {
            title: "참조 이미지를 살리는 편집",
            body: "장면이나 소재를 바꾸면서 피사체, 자세, 조명 관계를 유지하도록 요청할 수 있습니다.",
          },
          {
            title: "여러 참조를 하나의 구도로",
            body: "각 참조 이미지의 피사체와 요소를 합치고 위치를 구체적으로 지정합니다.",
          },
          {
            title: "정보 위계가 명확한 포스터",
            body: "제목, 설명, 제품 이미지를 중심으로 레이아웃을 구성합니다. 게시 전 작은 글자도 확인하세요.",
          },
        ],
        limits:
          "Berryon은 2K와 요청당 최대 4장을 지원합니다. 게시 전 참고 이미지와 주요 디테일을 비교하고 이미지 속 글자를 교정하세요.",
        ...seedreamMidjourneySectionCopy["seedream-4-5"].ko,
      },
    },
  },
  {
    slug: "seedream-5-lite",
    name: "Seedream 5 Lite",
    modelIds: ["seedream-5-lite"],
    relatedSlugs: ["seedream-4-5", "seedream-5-pro"],
    sources: [
      {
        title: "Seedream 5.0 Lite · ByteDance Seed",
        href: "https://seed.bytedance.com/en/seedream5_0_lite",
      },
      {
        title: "Introducing Seedream 5.0 Lite",
        href: "https://seed.bytedance.com/en/blog/deeper-thinking-more-accurate-generation-introducing-seedream-5-0-lite",
      },
    ],
    copy: {
      en: {
        headline: "Turn detailed instructions into visual structure.",
        summary:
          "Seedream 5 Lite brings stronger visual reasoning and instruction following to image creation, from presentation layouts to annotated edits.",
        capabilities: [
          {
            title: "Detailed scene instructions",
            body: "Specify several objects, their colors and relative positions in one composition. The official examples explore tightly constrained arrangements.",
          },
          {
            title: "Draw where the change belongs",
            body: "Use marks and rough shapes in a reference image to communicate placement, then describe the desired result.",
          },
          {
            title: "Information with a visual layout",
            body: "Explore illustrated mind maps, slide designs and product detail pages with a consistent hierarchy.",
          },
        ],
        limits:
          "Berryon offers 2K and 3K, with up to four images per request. Provide any facts or current data in your prompt; live web search is not available here. Check the finished image's text and information layout.",
        ...seedreamMidjourneySectionCopy["seedream-5-lite"].en,
      },
      "zh-CN": {
        headline: "把具体要求，组织成清楚的画面。",
        summary:
          "Seedream 5 Lite 将更强的视觉推理与指令理解用于生图，从演示文稿排版到带标注的图片编辑。",
        capabilities: [
          {
            title: "执行复杂画面要求",
            body: "在同一构图里指定多个物体的颜色与相对位置，官方示例展示了多条件约束的排列。",
          },
          {
            title: "画出修改发生的位置",
            body: "在参考图上用标记和粗略形状说明位置，再用文字描述想要的结果。",
          },
          {
            title: "把信息整理成视觉版面",
            body: "探索插画思维导图、幻灯片设计与产品详情页，建立统一的信息层次。",
          },
        ],
        limits:
          "Berryon 支持 2K、3K，每次最多四张。请在提示词中提供事实与最新数据，这里不提供实时联网检索。完成后检查文字和信息排布。",
        ...seedreamMidjourneySectionCopy["seedream-5-lite"]["zh-CN"],
      },
      ja: {
        headline: "細かな指示を、伝わる構図へ。",
        summary:
          "Seedream 5 Lite は視覚的な推論と指示理解を強化。スライドのレイアウトから注釈付き画像の編集まで活用できます。",
        capabilities: [
          {
            title: "複雑な画面の指示",
            body: "複数の物体、色、相対位置を一つの構図で指定。公式例では条件の多い配置を紹介しています。",
          },
          {
            title: "変更する場所を描いて伝える",
            body: "参照画像に印やラフな形を描き、位置と仕上がりを言葉で指定します。",
          },
          {
            title: "情報をビジュアルに整理",
            body: "図解付きのマインドマップ、スライド、商品詳細ページなどを探索できます。",
          },
        ],
        limits:
          "Berryon では 2K・3K、1 回につき最大 4 枚を生成できます。事実や最新データはプロンプトに含めてください。ここではリアルタイムのウェブ検索は使えません。完成後は文字と情報の配置を確認しましょう。",
        ...seedreamMidjourneySectionCopy["seedream-5-lite"].ja,
      },
      ko: {
        headline: "구체적인 지시를 명확한 구도로.",
        summary:
          "Seedream 5 Lite는 시각적 추론과 지시 이해를 강화해 슬라이드 레이아웃부터 주석 기반 이미지 편집까지 돕습니다.",
        capabilities: [
          {
            title: "복잡한 장면 지시",
            body: "여러 물체의 색상과 상대 위치를 한 구도 안에 지정합니다. 공식 예시는 조건이 많은 배치를 보여 줍니다.",
          },
          {
            title: "바꿀 위치를 그림으로 전달",
            body: "참조 이미지에 표시와 대략적인 형태를 그리고 원하는 결과를 글로 설명합니다.",
          },
          {
            title: "정보를 시각적으로 정리",
            body: "일관된 정보 위계를 갖춘 일러스트 마인드맵, 슬라이드, 제품 상세 페이지를 탐색하세요.",
          },
        ],
        limits:
          "Berryon은 2K·3K와 요청당 최대 4장을 지원합니다. 사실과 최신 데이터는 프롬프트에 직접 넣어 주세요. 여기서는 실시간 웹 검색을 사용할 수 없습니다. 완성된 이미지의 글자와 정보 배치를 확인하세요.",
        ...seedreamMidjourneySectionCopy["seedream-5-lite"].ko,
      },
    },
  },
  {
    slug: "seedream-5-pro",
    name: "Seedream 5 Pro",
    modelIds: ["seedream-5-pro"],
    relatedSlugs: ["seedream-4-5", "seedream-5-lite"],
    sources: [
      {
        title: "Seedream 5.0 Pro · ByteDance Seed",
        href: "https://seed.bytedance.com/en/seedream5_0_pro",
      },
      {
        title: "Introducing Seedream 5.0 Pro",
        href: "https://seed.bytedance.com/en/blog/beyond-generation-it-understands-design-introducing-seedream-5-0-pro",
      },
    ],
    copy: {
      en: {
        headline: "Design with detail, from layout to light.",
        summary:
          "Seedream 5 Pro focuses on dense information layouts, spatially guided edits and photographic materials, with multilingual image creation.",
        capabilities: [
          {
            title: "Dense information, readable hierarchy",
            body: "Combine illustrations, labels and charts in a composed infographic. Supply verified information and proofread the result.",
          },
          {
            title: "Sketches and spatial guidance",
            body: "Use an annotated reference to explain where a change belongs, or develop a rough layout into a finished visual.",
          },
          {
            title: "Materials, light and local language",
            body: "Explore reflective glass, textured surfaces and photographic lighting, alongside text in multiple languages.",
          },
        ],
        limits:
          "Berryon offers 1K and 2K, with up to four images per request. Use reference images and written instructions to guide changes. Layer separation is a separate tool, not an automatic result of image generation. Check fine text and preserved details.",
        ...seedreamMidjourneySectionCopy["seedream-5-pro"].en,
      },
      "zh-CN": {
        headline: "从信息排版，到光线材质。",
        summary:
          "Seedream 5 Pro 面向信息密集的版面、空间标注编辑与摄影材质表现，也支持多语言图像创作。",
        capabilities: [
          {
            title: "复杂信息，清晰层次",
            body: "将插画、标签与图表组织成信息图。请提供经过核实的数据，并校对生成结果。",
          },
          {
            title: "用草图和标注表达位置",
            body: "通过带标注的参考图说明修改区域，或把粗略布局发展成完整视觉设计。",
          },
          {
            title: "光影、材质与多语言",
            body: "探索玻璃反射、表面纹理和摄影光线，并结合多语言文字设计。",
          },
        ],
        limits:
          "Berryon 支持 1K、2K，每次最多四张。用参考图和文字说明引导修改；图层分离需要使用独立工具，生图不会自动返回分层文件。完成后检查小字与需要保留的细节。",
        ...seedreamMidjourneySectionCopy["seedream-5-pro"]["zh-CN"],
      },
      ja: {
        headline: "情報の配置から、光と素材まで。",
        summary:
          "Seedream 5 Pro は情報量の多いレイアウト、位置指定による編集、写真らしい素材表現に注力。多言語の画像制作にも対応します。",
        capabilities: [
          {
            title: "複雑な情報を読みやすく",
            body: "イラスト、ラベル、グラフを一つの図解に整理。確認済みの情報を入力し、結果を校正してください。",
          },
          {
            title: "スケッチと注釈で位置を指定",
            body: "注釈付きの参照画像で変更箇所を示したり、ラフな配置を完成イメージに発展させたりできます。",
          },
          {
            title: "光、素材、多言語の表現",
            body: "ガラスの反射、表面の質感、写真の照明と、多言語の文字デザインを探索できます。",
          },
        ],
        limits:
          "Berryon では 1K・2K、1 回につき最大 4 枚を生成できます。参考画像と文章で変更内容を伝えてください。レイヤー分離は別のツールで行い、画像生成から自動でレイヤー付きファイルが返るわけではありません。小さな文字と残したい細部を確認しましょう。",
        ...seedreamMidjourneySectionCopy["seedream-5-pro"].ja,
      },
      ko: {
        headline: "정보 배치부터 빛과 소재까지.",
        summary:
          "Seedream 5 Pro는 정보가 많은 레이아웃, 위치 지시 편집, 사진 같은 소재 표현에 중점을 두며 다국어 이미지 제작도 지원합니다.",
        capabilities: [
          {
            title: "복잡한 정보를 읽기 쉽게",
            body: "삽화, 라벨, 차트를 하나의 인포그래픽으로 구성합니다. 검증한 정보를 제공하고 결과를 교정하세요.",
          },
          {
            title: "스케치와 주석으로 위치 전달",
            body: "주석이 있는 참조 이미지로 수정 영역을 지정하거나 대략적인 배치를 완성된 시안으로 발전시킵니다.",
          },
          {
            title: "빛과 소재, 다국어 표현",
            body: "유리 반사, 표면 질감, 사진 조명을 여러 언어의 텍스트 디자인과 함께 탐색합니다.",
          },
        ],
        limits:
          "Berryon은 1K·2K와 요청당 최대 4장을 지원합니다. 참고 이미지와 글로 수정할 부분을 안내하세요. 레이어 분리는 별도 도구로 진행하며, 이미지 생성 시 레이어 파일이 자동으로 나오지는 않습니다. 작은 글자와 유지할 디테일을 확인하세요.",
        ...seedreamMidjourneySectionCopy["seedream-5-pro"].ko,
      },
    },
  },
  {
    slug: "midjourney",
    name: "Midjourney",
    modelIds: ["midjourney-v8.2", "midjourney-v8.1", "midjourney-v7"],
    relatedSlugs: ["seedream-4-5", "seedream-5-pro"],
    sources: [
      {
        title: "Midjourney · Version guide",
        href: "https://docs.midjourney.com/hc/en-us/articles/32199405667853-Version",
      },
      { title: "Version 8.2", href: "https://www.midjourney.com/updates/version-8-2" },
      { title: "V8.1 Alpha", href: "https://updates.midjourney.com/v8-1-alpha/" },
      { title: "V7 Alpha", href: "https://updates.midjourney.com/v7-alpha/" },
    ],
    copy: {
      en: {
        headline: "Explore three generations of visual direction.",
        summary:
          "Compare Midjourney 8.2, 8.1 and 7 for editorial images, atmospheric scenes and illustration. Choose the version that fits your visual intent.",
        capabilities: [
          {
            title: "8.2: a bolder visual direction",
            body: "The release focuses on aesthetics and image quality, with more adventurous compositions and stronger visual character.",
          },
          {
            title: "8.1: detail and HD output",
            body: "Explore detailed prompts and native 2K HD images. Its visual language stays close to V7 while improving prompt handling.",
          },
          {
            title: "7: texture and coherent subjects",
            body: "V7 emphasizes rich textures and more coherent bodies, hands and objects. It remains useful for exploring a different rendering character.",
          },
        ],
        limits:
          "Each request returns four candidates. Versions 8.1 and 8.2 offer HD; V7 offers 1K. Berryon currently exposes version, prompt, aspect ratio and output size. Raw, image-reference strength, Personalization, Moodboards, Omni Reference and Midjourney's Edit Model are not available here.",
        ...seedreamMidjourneySectionCopy.midjourney.en,
      },
      "zh-CN": {
        headline: "探索三个版本的视觉表达。",
        summary:
          "比较 Midjourney 8.2、8.1 与 7 在编辑风格图片、氛围场景和插画中的表现，选择适合创作意图的版本。",
        capabilities: [
          {
            title: "8.2：更鲜明的视觉方向",
            body: "此次更新聚焦审美与画质，强调更大胆的构图与视觉个性。",
          },
          {
            title: "8.1：细节与 HD 输出",
            body: "适合探索详细提示词与原生 2K HD 图像，延续接近 V7 的视觉语言并改善指令理解。",
          },
          {
            title: "7：纹理与主体协调",
            body: "V7 重视丰富纹理以及身体、手部和物体的协调表现，可用于探索不同的成像风格。",
          },
        ],
        limits:
          "每次返回四张候选图，8.1 和 8.2 支持 HD，V7 支持 1K。Berryon 当前开放版本、提示词、画幅和输出尺寸；暂未开放 Raw、参考图强度、个性化、Moodboards、Omni Reference 与 Edit Model。",
        ...seedreamMidjourneySectionCopy.midjourney["zh-CN"],
      },
      ja: {
        headline: "3 世代のビジュアル表現を探索。",
        summary:
          "Midjourney 8.2・8.1・7 を、エディトリアル画像、雰囲気のあるシーン、イラストで比較。制作意図に合うバージョンを選べます。",
        capabilities: [
          {
            title: "8.2：より大胆な表現",
            body: "美的表現と画質に重点を置く更新。大胆な構図と個性のあるビジュアルを追求します。",
          },
          {
            title: "8.1：細部と HD 出力",
            body: "詳細なプロンプトとネイティブ 2K HD を探索。V7 に近い表現を保ちつつ、指示理解を改善しています。",
          },
          {
            title: "7：質感と被写体の整合性",
            body: "豊かな質感と、身体、手、物体の整合性を重視。異なる描画の個性を試せます。",
          },
        ],
        limits:
          "毎回 4 枚の候補を生成します。8.1・8.2 は HD、V7 は 1K に対応します。Berryon で現在使えるのはバージョン、プロンプト、アスペクト比、出力サイズです。Raw、画像参照の強さ、Personalization、Moodboards、Omni Reference、Edit Model は未提供です。",
        ...seedreamMidjourneySectionCopy.midjourney.ja,
      },
      ko: {
        headline: "세 세대의 시각적 표현을 탐색하세요.",
        summary:
          "Midjourney 8.2, 8.1, 7을 에디토리얼 이미지, 분위기 있는 장면, 일러스트로 비교하고 의도에 맞는 버전을 선택하세요.",
        capabilities: [
          {
            title: "8.2: 더 대담한 시각적 방향",
            body: "미적 표현과 이미지 품질에 초점을 맞춘 업데이트로 대담한 구도와 시각적 개성을 추구합니다.",
          },
          {
            title: "8.1: 디테일과 HD 출력",
            body: "상세한 프롬프트와 네이티브 2K HD 이미지를 탐색하세요. V7에 가까운 시각 언어를 유지하며 지시 이해를 개선합니다.",
          },
          {
            title: "7: 질감과 피사체의 일관성",
            body: "풍부한 질감과 신체, 손, 물체의 일관된 표현에 중점을 두며 다른 렌더링 개성을 탐색할 수 있습니다.",
          },
        ],
        limits:
          "요청마다 후보 이미지 4장이 생성됩니다. 8.1과 8.2는 HD, V7은 1K를 지원합니다. Berryon에서는 현재 버전, 프롬프트, 화면 비율과 출력 크기를 설정할 수 있으며 Raw, 이미지 참조 강도, Personalization, Moodboards, Omni Reference와 Edit Model은 제공하지 않습니다.",
        ...seedreamMidjourneySectionCopy.midjourney.ko,
      },
    },
  },
];
