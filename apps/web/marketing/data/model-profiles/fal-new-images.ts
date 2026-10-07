import type { ModelProfile } from "./types";

export const falNewImageProfiles: ModelProfile[] = [
  {
    slug: "ideogram-4-5",
    name: "Ideogram 4.5",
    modelIds: ["ideogram-4.5"],
    relatedSlugs: ["gpt-image-1-5", "flux-3"],
    sources: [
      {
        title: "Ideogram 4.5 · fal text-to-image API",
        href: "https://fal.ai/models/ideogram/v4.5/api",
      },
      {
        title: "Ideogram 4.5 · fal edit API",
        href: "https://fal.ai/models/ideogram/v4.5/edit/api",
      },
    ],
    copy: {
      en: {
        headline: "Put the right words in the right place.",
        summary:
          "Use Ideogram 4.5 to explore posters and product graphics with short, exact copy. This page generates images from text; targeted edits with reference images happen in the Berryon canvas.",
        capabilities: [
          {
            title: "Short copy in the composition",
            body: "Give the exact headline, its position and the visual hierarchy for a poster or label. Check every letter in the result before publishing.",
          },
          {
            title: "Directed graphic layouts",
            body: "Describe the product, palette, background and space reserved for type to develop several visual directions.",
          },
          {
            title: "Targeted reference edits",
            body: "In the Berryon canvas, start with a primary image and up to four supporting references, then describe the change you want. Compare the output with the source for details that matter.",
          },
        ],
        limits:
          "This page generates one image from text at 1K or 2K with a quality setting. Use the Berryon canvas for up to four outputs or reference edits. In high-precision reference edits, the result follows the primary source image's proportions; very large sources may be reduced before editing. Check exact text and important source details.",
        useCases: [
          {
            title: "Type-led event posters",
            body: "Specify a short event title and where it should sit among the subject, color and negative space.",
          },
          {
            title: "Product graphic revisions",
            body: "In the canvas, use a product image as the primary reference and describe a focused visual change, such as a new color treatment.",
          },
        ],
        workflow: [
          {
            title: "Write exact copy",
            body: "Put the required words in quotes and describe their position, size and relationship to the subject.",
          },
          {
            title: "Choose output settings",
            body: "Select 1K or 2K and a quality level for one image. Open the canvas for multiple outputs or reference-based editing.",
          },
          {
            title: "Proof the image",
            body: "Check spelling, small type and product details; compare edited results with their references before use.",
          },
        ],
        faqs: [
          {
            question: "How do quality settings affect credits?",
            answer:
              "Berryon charges 4, 8 or 30 credits per image for low, medium or high quality. In the canvas, a multi-output request scales with the number of images.",
          },
          {
            question: "Can I upload a reference on this page?",
            answer:
              "No. This generator creates images from text. For reference edits, use the Berryon canvas with one primary image and up to four additional references.",
          },
          {
            question: "Will the lettering or original image stay exact?",
            answer:
              "No exact match is guaranteed. Proofread generated text and inspect important details against the original image after an edit.",
          },
        ],
      },
      "zh-CN": {
        headline: "把指定文字，放进合适的位置。",
        summary:
          "用 Ideogram 4.5 探索包含简短、准确文案的海报与产品平面图。本页根据文字生图；结合参考图做定向修改，请进入 Berryon 画布。",
        capabilities: [
          {
            title: "让短文案成为画面的一部分",
            body: "写明标题原文、位置与视觉层次，用于海报或标签；发布前仍要逐字校对。",
          },
          {
            title: "按要求组织平面版式",
            body: "描述产品、配色、背景与文字留白，探索不同的视觉方向。",
          },
          {
            title: "参考图定向修改",
            body: "在 Berryon 画布中，用第一张图作为主图，最多再加入四张辅助参考，并描述要改的内容；完成后对照原图检查关键细节。",
          },
        ],
        limits:
          "此页根据文字生成一张图片，可选 1K 或 2K 与质量档。多张输出（最多四张）或参考图编辑请进入 Berryon 画布。高精度参考图编辑的结果会沿用第一张主图的比例；过大的源图在编辑前可能缩小。请检查文字与原图的重要细节。",
        useCases: [
          {
            title: "以文字为主的活动海报",
            body: "指定简短活动标题，以及它与主体、配色和留白的关系。",
          },
          {
            title: "产品画面的局部改版",
            body: "在画布中以产品图为主参考，描述明确的改动，例如调整配色。",
          },
        ],
        workflow: [
          {
            title: "写清准确文案",
            body: "用引号标出必须出现的文字，并说明位置、大小及它与主体的关系。",
          },
          {
            title: "选择生成设置",
            body: "选择 1K 或 2K 与质量档，生成一张图片；需要多张输出或参考图改图时进入画布。",
          },
          {
            title: "校对成图",
            body: "检查拼写、小字与产品细节；编辑结果还要与参考图逐项对照。",
          },
        ],
        faqs: [
          {
            question: "不同质量档需要多少积分？",
            answer:
              "Berryon 的低、中、高质量分别为每张 4、8、30 积分；画布中的多张输出按张数计费。",
          },
          {
            question: "可以在此页上传参考图吗？",
            answer:
              "不可以。此页仅根据文字生图；参考图编辑请在 Berryon 画布中使用一张主图和最多四张辅助参考。",
          },
          {
            question: "文字和原图能完全保持一致吗？",
            answer: "不能保证。请校对生成文字，并在编辑后对照原图检查需要保留的细节。",
          },
        ],
      },
      ja: {
        headline: "指定した言葉を、狙った位置へ。",
        summary:
          "Ideogram 4.5 で短く正確なコピーを含むポスターや商品グラフィックを検討できます。このページはテキストから生成し、参考画像を使う部分的な編集は Berryon キャンバスで行います。",
        capabilities: [
          {
            title: "構図に組み込む短いコピー",
            body: "見出しの正確な文言、位置、視覚的な優先順位を指定します。公開前に文字を一つずつ確認してください。",
          },
          {
            title: "意図を伝えるレイアウト",
            body: "商品、配色、背景、文字のための余白を記述し、複数の方向性を試します。",
          },
          {
            title: "参考画像を使った部分編集",
            body: "Berryon キャンバスでは最初の画像を主画像とし、補助画像を最大 4 枚追加できます。変更点を伝え、重要な細部は元画像と比較します。",
          },
        ],
        limits:
          "このページではテキストから 1K・2K の画像を品質設定付きで 1 枚生成します。最大 4 枚の出力や参考画像の編集には Berryon キャンバスを使います。高精度の参考画像編集では結果は最初の主画像の比率に従い、大きすぎる元画像は編集前に縮小される場合があります。文字と重要な細部を確認してください。",
        useCases: [
          {
            title: "文字が主役のイベントポスター",
            body: "短いイベント名と、被写体、色、余白に対する位置を指定します。",
          },
          {
            title: "商品グラフィックの修正",
            body: "キャンバスで商品画像を主参照にし、色の変更など対象を絞った修正を指示します。",
          },
        ],
        workflow: [
          {
            title: "正確なコピーを書く",
            body: "必須の文言を引用符で囲み、位置、大きさ、被写体との関係を説明します。",
          },
          {
            title: "出力を設定する",
            body: "1K・2K と品質を選び、1 枚生成します。複数枚の出力や参考画像の編集はキャンバスで行います。",
          },
          {
            title: "完成画像を校正する",
            body: "綴り、小さな文字、商品の細部を確認し、編集結果を参考画像と照合します。",
          },
        ],
        faqs: [
          {
            question: "品質によってクレジットは変わりますか？",
            answer:
              "Berryon の低・中・高品質は 1 枚あたり 4・8・30 クレジットです。キャンバスで複数枚を出力する場合は枚数に応じて増えます。",
          },
          {
            question: "このページで参考画像をアップロードできますか？",
            answer:
              "いいえ。このページはテキストから生成します。参考画像の編集は Berryon キャンバスで、主画像 1 枚と補助画像最大 4 枚を使います。",
          },
          {
            question: "文字や元画像は完全に維持されますか？",
            answer:
              "保証されません。生成した文字を校正し、編集後は残したい細部を元画像と比べてください。",
          },
        ],
      },
      ko: {
        headline: "원하는 문구를 원하는 자리에.",
        summary:
          "Ideogram 4.5로 짧고 정확한 문구가 들어간 포스터와 제품 그래픽을 탐색하세요. 이 페이지는 텍스트로 이미지를 만들며, 참조 이미지를 활용한 부분 수정은 Berryon 캔버스에서 진행합니다.",
        capabilities: [
          {
            title: "구도에 들어가는 짧은 문구",
            body: "제목의 정확한 문구, 위치, 시각적 우선순위를 지정하세요. 게시 전 모든 글자를 확인해야 합니다.",
          },
          {
            title: "의도에 맞춘 그래픽 배치",
            body: "제품, 색상, 배경과 문구를 위한 여백을 설명해 여러 시각 방향을 시험하세요.",
          },
          {
            title: "참조 이미지의 부분 수정",
            body: "Berryon 캔버스에서 첫 이미지를 기본 이미지로 사용하고 보조 참조를 최대 4장 추가한 뒤 변경 내용을 설명하세요. 중요한 부분은 원본과 비교하세요.",
          },
        ],
        limits:
          "이 페이지는 텍스트로 1K·2K 이미지 한 장을 생성하며 품질을 선택할 수 있습니다. 최대 4장의 출력이나 참조 이미지 편집은 Berryon 캔버스에서 진행하세요. 고정밀 참조 이미지 편집 결과는 첫 번째 기본 이미지의 비율을 따르며 매우 큰 원본은 편집 전에 축소될 수 있습니다. 글자와 중요한 원본 세부 사항을 확인하세요.",
        useCases: [
          {
            title: "문구 중심의 행사 포스터",
            body: "짧은 행사 제목과 피사체, 색상, 여백 사이의 배치를 지정하세요.",
          },
          {
            title: "제품 그래픽 수정",
            body: "캔버스에서 제품 사진을 기본 참조로 두고 색상 변경처럼 범위가 분명한 수정을 지시하세요.",
          },
        ],
        workflow: [
          {
            title: "정확한 문구 작성",
            body: "필수 문구를 따옴표로 묶고 위치, 크기, 피사체와의 관계를 설명하세요.",
          },
          {
            title: "출력 설정 선택",
            body: "1K·2K와 품질을 선택해 한 장을 생성하세요. 여러 장의 출력이나 참조 이미지 편집은 캔버스에서 진행합니다.",
          },
          {
            title: "완성 이미지 검수",
            body: "철자, 작은 글자, 제품 세부 사항을 확인하고 편집 결과를 참조 이미지와 비교하세요.",
          },
        ],
        faqs: [
          {
            question: "품질별 크레딧은 얼마인가요?",
            answer:
              "Berryon의 낮음·중간·높음 품질은 이미지당 각각 4·8·30 크레딧이며 캔버스에서 여러 장을 출력하면 장수만큼 늘어납니다.",
          },
          {
            question: "이 페이지에 참조 이미지를 올릴 수 있나요?",
            answer:
              "아니요. 이 페이지는 텍스트로 생성합니다. 참조 이미지 편집은 Berryon 캔버스에서 기본 이미지 1장과 보조 참조 최대 4장으로 진행하세요.",
          },
          {
            question: "글자와 원본 이미지는 정확히 유지되나요?",
            answer:
              "보장되지 않습니다. 생성된 문구를 교정하고 편집 후 중요한 세부 사항을 원본과 비교하세요.",
          },
        ],
      },
    },
  },
  {
    slug: "flux-3",
    name: "FLUX.3 Image",
    modelIds: ["flux-3-image"],
    relatedSlugs: ["flux-2", "ideogram-4-5"],
    sources: [
      {
        title: "FLUX.3 · fal text-to-image API",
        href: "https://fal.ai/models/blackforestlabs/flux-3/text-to-image/api",
      },
      {
        title: "FLUX.3 · fal edit-image API",
        href: "https://fal.ai/models/blackforestlabs/flux-3/edit-image/api",
      },
    ],
    copy: {
      en: {
        headline: "Shape a product scene with light and layout.",
        summary:
          "Explore product still lifes and graphic compositions with FLUX.3 Image. This page creates new images from text; try reference-image edits in the Berryon canvas.",
        capabilities: [
          {
            title: "Product scenes with material cues",
            body: "Describe surfaces, lighting, shadows and camera angle to direct a product still life.",
          },
          {
            title: "Graphic compositions",
            body: "Set the palette, subject placement and space for a short headline when exploring campaign layouts.",
          },
          {
            title: "Reference-supported direction",
            body: "Try adding references in the Berryon canvas to guide an edit. Describe each image's role and inspect the resulting details.",
          },
        ],
        limits:
          "Berryon currently offers 1K and one image per request. This page is text-to-image; reference-image editing is in the canvas, with up to ten inputs supported by the model. Check small text and product details in every output.",
        useCases: [
          {
            title: "Product still lifes",
            body: "Stage a product against a deliberate backdrop with specific materials, light and shadow.",
          },
          {
            title: "Campaign layout concepts",
            body: "Explore a composition with a defined product position, palette and short copy area.",
          },
        ],
        workflow: [
          {
            title: "Describe the shot",
            body: "Name the subject, surface, light source, camera view and desired space for copy.",
          },
          {
            title: "Generate one direction",
            body: "Choose a ratio and generate one 1K image. Open the canvas when your brief needs image references.",
          },
          {
            title: "Review and iterate",
            body: "Check material appearance, layout and any text, then refine the prompt or canvas edit.",
          },
        ],
        faqs: [
          {
            question: "What does a generation cost?",
            answer:
              "A 1K FLUX.3 Image output costs 8 Berryon credits. Each request returns one image.",
          },
          {
            question: "Can I add references here?",
            answer:
              "This page takes a text prompt only. Use the Berryon canvas for reference-image editing; the model supports up to ten inputs on that path.",
          },
          {
            question: "Can it keep a source image pixel-for-pixel?",
            answer:
              "No pixel-for-pixel preservation is guaranteed. Compare the result with each reference and check critical product details.",
          },
        ],
      },
      "zh-CN": {
        headline: "用光线和版式，搭出产品场景。",
        summary:
          "用 FLUX.3 Image 探索产品静物与平面构图。本页根据文字生成新图；需要参考图编辑时，可在 Berryon 画布中尝试。",
        capabilities: [
          {
            title: "材质明确的产品场景",
            body: "描述表面质感、光线、阴影与机位，引导产品静物构图。",
          },
          {
            title: "平面构图探索",
            body: "为广告画面设定配色、主体位置和简短标题的留白。",
          },
          {
            title: "参考图辅助创作",
            body: "在 Berryon 画布中尝试添加参考图来引导编辑；说明每张图的用途，并检查生成细节。",
          },
        ],
        limits:
          "Berryon 当前提供 1K，每次一张。本页只支持文生图；参考图编辑在画布中进行，模型在该路径最多支持十张输入。每张成图都需检查小字与产品细节。",
        useCases: [
          {
            title: "产品静物图",
            body: "用明确的材质、光线和阴影，在有意设计的背景前布置产品。",
          },
          {
            title: "广告版式概念",
            body: "探索产品位置、配色与简短文案区域都清楚的构图。",
          },
        ],
        workflow: [
          {
            title: "描述镜头",
            body: "写明主体、表面、光源、视角及文案需要的空间。",
          },
          {
            title: "生成一个方向",
            body: "选择画幅，生成一张 1K 图片；需要参考图时进入画布。",
          },
          {
            title: "检查并迭代",
            body: "检查材质、版式和文字，再调整提示词或画布中的编辑要求。",
          },
        ],
        faqs: [
          {
            question: "生成一次需要多少积分？",
            answer: "一张 1K 的 FLUX.3 Image 图片需要 8 个 Berryon 积分；每次只返回一张。",
          },
          {
            question: "此页可以添加参考图吗？",
            answer:
              "此页只接受文字提示。参考图编辑请进入 Berryon 画布；模型在该路径最多支持十张输入。",
          },
          {
            question: "能逐像素保留原图吗？",
            answer: "不能保证。请将结果与参考图对照，检查重要的产品细节。",
          },
        ],
      },
      ja: {
        headline: "光とレイアウトで、商品シーンを形に。",
        summary:
          "FLUX.3 Image で商品スチルとグラフィック構成を探索できます。このページはテキストから新しい画像を生成します。参考画像を使う編集は Berryon キャンバスで試せます。",
        capabilities: [
          {
            title: "素材感のある商品シーン",
            body: "表面、照明、影、カメラ角度を指定して商品スチルを構成します。",
          },
          {
            title: "グラフィックの構成",
            body: "広告案の配色、被写体の配置、短い見出しの余白を決めます。",
          },
          {
            title: "参考画像を使う方向づけ",
            body: "Berryon キャンバスで参考画像を追加して編集を試せます。各画像の役割を説明し、結果の細部を確認してください。",
          },
        ],
        limits:
          "Berryon で現在選べるのは 1K、1 回につき 1 枚です。このページはテキストからの生成のみ。参考画像の編集はキャンバスで行い、この経路では最大 10 枚を入力できます。小さな文字と商品の細部を確認してください。",
        useCases: [
          {
            title: "商品スチル",
            body: "素材、光、影を指定し、意図した背景の前に商品を配置します。",
          },
          {
            title: "広告レイアウト案",
            body: "商品の位置、配色、短いコピーの領域を定めた構図を試します。",
          },
        ],
        workflow: [
          {
            title: "撮影イメージを書く",
            body: "被写体、表面、光源、視点、コピーのための余白を指定します。",
          },
          {
            title: "1 案を生成する",
            body: "比率を選んで 1K の画像を 1 枚生成します。参考画像が必要ならキャンバスを開きます。",
          },
          {
            title: "確認して調整する",
            body: "素材感、配置、文字を確認し、プロンプトやキャンバスの編集指示を調整します。",
          },
        ],
        faqs: [
          {
            question: "生成に必要なクレジットは？",
            answer:
              "FLUX.3 Image の 1K 画像は 1 枚 8 Berryon クレジットです。1 回の生成で 1 枚返ります。",
          },
          {
            question: "このページに参考画像を追加できますか？",
            answer:
              "このページはテキストのみです。参考画像の編集は Berryon キャンバスで行い、この経路で最大 10 枚の入力に対応します。",
          },
          {
            question: "元画像のピクセルを完全に保てますか？",
            answer:
              "保証されません。結果を参考画像と比較し、重要な商品ディテールを確認してください。",
          },
        ],
      },
      ko: {
        headline: "빛과 레이아웃으로 제품 장면을 구성하세요.",
        summary:
          "FLUX.3 Image로 제품 정물과 그래픽 구도를 탐색하세요. 이 페이지는 텍스트로 새 이미지를 생성하며 참조 이미지를 활용한 편집은 Berryon 캔버스에서 시도할 수 있습니다.",
        capabilities: [
          {
            title: "소재가 드러나는 제품 장면",
            body: "표면, 조명, 그림자와 카메라 각도를 설명해 제품 정물을 구성하세요.",
          },
          {
            title: "그래픽 구도",
            body: "광고 시안의 색상, 피사체 위치와 짧은 제목을 위한 여백을 정하세요.",
          },
          {
            title: "참조 이미지를 활용한 방향 지정",
            body: "Berryon 캔버스에서 참조 이미지를 추가해 편집을 시도하세요. 각 이미지의 역할을 설명하고 결과를 확인하세요.",
          },
        ],
        limits:
          "Berryon에서 현재 제공하는 출력은 1K, 요청당 1장입니다. 이 페이지는 텍스트 투 이미지만 지원하며 참조 이미지 편집은 캔버스에서 진행합니다. 해당 경로의 입력은 최대 10장입니다. 작은 글자와 제품 세부 사항을 확인하세요.",
        useCases: [
          {
            title: "제품 정물",
            body: "소재, 빛과 그림자를 정하고 의도한 배경 앞에 제품을 배치하세요.",
          },
          {
            title: "광고 레이아웃 시안",
            body: "제품 위치, 색상과 짧은 문구 영역이 정해진 구도를 탐색하세요.",
          },
        ],
        workflow: [
          {
            title: "촬영 장면 설명",
            body: "피사체, 표면, 광원, 시점과 문구를 위한 여백을 명시하세요.",
          },
          {
            title: "한 장 생성",
            body: "화면 비율을 고르고 1K 이미지 한 장을 생성하세요. 참조 이미지가 필요하면 캔버스를 엽니다.",
          },
          {
            title: "검토하고 수정",
            body: "소재 표현, 배치, 글자를 확인한 뒤 프롬프트나 캔버스 편집 지시를 조정하세요.",
          },
        ],
        faqs: [
          {
            question: "생성 비용은 얼마인가요?",
            answer: "FLUX.3 Image의 1K 이미지는 8 Berryon 크레딧이며 요청당 1장이 반환됩니다.",
          },
          {
            question: "이 페이지에 참조 이미지를 추가할 수 있나요?",
            answer:
              "이 페이지는 텍스트만 받습니다. 참조 이미지 편집은 Berryon 캔버스에서 진행하며 해당 경로는 최대 10장까지 지원합니다.",
          },
          {
            question: "원본을 픽셀 단위로 그대로 유지할 수 있나요?",
            answer:
              "보장되지 않습니다. 결과를 참조 이미지와 비교해 중요한 제품 세부 사항을 확인하세요.",
          },
        ],
      },
    },
  },
];
