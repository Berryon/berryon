import { MARKETING_PRICES as PRICES } from "../../lib/marketing-price";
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
        seoDescription:
          "Generate posters and product graphics with short, exact text using Ideogram 4.5 at 1K or 2K. Open the Berryon canvas for multi-reference image edits.",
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
            question: "How do quality settings affect the price?",
            answer: `Berryon charges ${PRICES.ideogramLow}, ${PRICES.ideogramMedium} or ${PRICES.ideogramHigh} per image for low, medium or high quality. In the canvas, a multi-output request scales with the number of images.`,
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
            question: "不同质量档要多少钱？",
            answer: `Berryon 的低、中、高质量分别为每张 ${PRICES.ideogramLow}、${PRICES.ideogramMedium}、${PRICES.ideogramHigh}；画布中的多张输出按张数计费。`,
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
            question: "品質によって料金は変わりますか？",
            answer: `Berryon の低・中・高品質は 1 枚あたり ${PRICES.ideogramLow}・${PRICES.ideogramMedium}・${PRICES.ideogramHigh} です。キャンバスで複数枚を出力する場合は枚数に応じて増えます。`,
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
            question: "품질별 가격은 얼마인가요?",
            answer: `Berryon의 낮음·중간·높음 품질은 이미지당 각각 ${PRICES.ideogramLow}·${PRICES.ideogramMedium}·${PRICES.ideogramHigh}이며 캔버스에서 여러 장을 출력하면 장수만큼 늘어납니다.`,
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
    layout: "visual",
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
        h1: "FLUX.3 Image AI image generator",
        headline: "FLUX.3 Image AI image generator",
        summary: `Text-to-image with FLUX.3 Image at 1K. Each request returns one image for ${PRICES.flux3Image}. The lead stills are Berryon outputs: a gallery wall, a stone-hall coat, a rain courtyard, and a woven chair. Only the gallery wall reads berryon.ai.`,
        seoDescription: `Text-to-image with FLUX.3 Image at 1K, one image per request for ${PRICES.flux3Image}. Explore real Berryon outputs and open the canvas for reference-guided edits.`,
        capabilities: [
          {
            title: "Campaign stills",
            body: "The lead set is three 16:9 frames and one 9:16 frame, each a 1K FLUX.3 Image output.",
          },
          {
            title: `One image, ${PRICES.flux3Image}`,
            body: `This page generates one 1K image from a text prompt for ${PRICES.flux3Image}.`,
          },
          {
            title: "Canvas for edits",
            body: "Reference uploads and image edits stay on the Berryon canvas, with up to ten inputs.",
          },
        ],
        limits: `This page is text-to-image. FLUX.3 Image returns one 1K image per request for ${PRICES.flux3Image}. Reference-image edits stay on the Berryon canvas, with up to ten inputs.`,
        useCases: [],
        workflow: [],
        faqs: [
          {
            question: "Is this page a FLUX.3 Image generator?",
            answer: `Yes. It runs FLUX.3 Image as text-to-image: one 1K image per request, for ${PRICES.flux3Image}.`,
          },
          {
            question: "Which lead still shows berryon.ai?",
            answer:
              "Only the gallery wall. The stone-hall coat, the rain courtyard, and the woven chair are unmarked.",
          },
          {
            question: "Can I add references here?",
            answer:
              "This page takes a text prompt only. Use the Berryon canvas for reference-image editing; that path supports up to ten inputs.",
          },
        ],
      },
      "zh-CN": {
        h1: "FLUX.3 Image AI 图片生成器",
        headline: "FLUX.3 Image AI 图片生成器",
        summary: `用 FLUX.3 Image 做文生图，1K，每次一张，${PRICES.flux3Image}。前面四张是 Berryon 成片：展厅字标、石厅大衣、雨中庭院和编织皮椅。只有展厅墙面写着 berryon.ai。`,
        capabilities: [
          {
            title: "广告成片",
            body: "前面是三张 16:9 和一张 9:16，都是 1K 的 FLUX.3 Image 输出。",
          },
          {
            title: `一张，${PRICES.flux3Image}`,
            body: `此页根据文字提示生成一张 1K 图片，${PRICES.flux3Image}。`,
          },
          { title: "改图在画布", body: "参考图上传和改图在 Berryon 画布完成，最多十张输入。" },
        ],
        limits: `此页只做文生图。FLUX.3 Image 每次返回一张 1K 图片，${PRICES.flux3Image}。参考图编辑请到 Berryon 画布，最多十张输入。`,
        useCases: [],
        workflow: [],
        faqs: [
          {
            question: "这个页面是 FLUX.3 Image 图片生成器吗？",
            answer: `是。这里用 FLUX.3 Image 做文生图，每次一张 1K，${PRICES.flux3Image}。`,
          },
          {
            question: "哪张成片有 berryon.ai？",
            answer: "只有展厅墙面。石厅大衣、雨中庭院和编织皮椅都没有文字。",
          },
          {
            question: "此页可以添加参考图吗？",
            answer: "此页只接受文字提示。参考图编辑请进入 Berryon 画布，该路径最多十张输入。",
          },
        ],
      },
      ja: {
        h1: "FLUX.3 Image AI画像生成",
        headline: "FLUX.3 Image AI画像生成",
        summary: `FLUX.3 Image のテキストから画像。1K、1回につき1枚、${PRICES.flux3Image}。先頭の四枚は Berryon の出力で、ギャラリーの文字、石のホールのコート、雨の中庭、編み皮の椅子。berryon.ai と読めるのはギャラリーの壁だけ。`,
        capabilities: [
          {
            title: "キャンペーン静止画",
            body: "先頭は 16:9 が三枚、9:16 が一枚。いずれも 1K の FLUX.3 Image 出力です。",
          },
          {
            title: `1枚、${PRICES.flux3Image}`,
            body: `このページはテキストから 1K の画像を 1 枚生成し、${PRICES.flux3Image} です。`,
          },
          {
            title: "編集はキャンバス",
            body: "参照画像と編集は Berryon キャンバスで行い、入力は最大 10 枚です。",
          },
        ],
        limits: `このページはテキストからの画像生成です。FLUX.3 Image は 1 回につき 1K を 1 枚、${PRICES.flux3Image}。参照画像の編集は Berryon キャンバスで、入力は最大 10 枚。`,
        useCases: [],
        workflow: [],
        faqs: [
          {
            question: "このページは FLUX.3 Image の画像生成ですか？",
            answer: `はい。FLUX.3 Image でテキストから画像を生成し、1 回につき 1K を 1 枚、${PRICES.flux3Image} です。`,
          },
          {
            question: "どの画像に berryon.ai がありますか？",
            answer: "ギャラリーの壁だけです。コート、中庭、椅子の三枚に文字はありません。",
          },
          {
            question: "このページに参考画像を追加できますか？",
            answer:
              "このページはテキストのみです。参考画像の編集は Berryon キャンバスで、入力は最大 10 枚です。",
          },
        ],
      },
      ko: {
        h1: "FLUX.3 Image AI 이미지 생성기",
        headline: "FLUX.3 Image AI 이미지 생성기",
        summary: `FLUX.3 Image 텍스트 투 이미지. 1K, 요청당 1장, ${PRICES.flux3Image}. 앞의 네 장은 Berryon 결과로, 갤러리 사인, 돌 홀의 코트, 비 오는 안뜰, 우븐 가죽 의자. berryon.ai가 읽히는 것은 갤러리 벽뿐이다.`,
        capabilities: [
          {
            title: "캠페인 스틸",
            body: "앞의 세트는 16:9 세 장과 9:16 한 장이며, 모두 1K FLUX.3 Image 출력입니다.",
          },
          {
            title: `한 장, ${PRICES.flux3Image}`,
            body: `이 페이지는 텍스트로 1K 이미지 한 장을 만들며 ${PRICES.flux3Image}입니다.`,
          },
          {
            title: "편집은 캔버스",
            body: "참고 이미지와 편집은 Berryon 캔버스에서 하며 입력은 최대 10장입니다.",
          },
        ],
        limits: `이 페이지는 텍스트 투 이미지입니다. FLUX.3 Image는 요청당 1K 한 장, ${PRICES.flux3Image}. 참조 이미지 편집은 Berryon 캔버스에서 하며 입력은 최대 10장입니다.`,
        useCases: [],
        workflow: [],
        faqs: [
          {
            question: "이 페이지는 FLUX.3 Image 이미지 생성기인가요?",
            answer: `예. FLUX.3 Image로 텍스트 투 이미지를 만들며 요청당 1K 한 장, ${PRICES.flux3Image}입니다.`,
          },
          {
            question: "어떤 스틸에 berryon.ai가 있나요?",
            answer: "갤러리 벽뿐입니다. 코트, 안뜰, 의자 세 장에는 글자가 없습니다.",
          },
          {
            question: "이 페이지에 참조 이미지를 추가할 수 있나요?",
            answer:
              "이 페이지는 텍스트만 받습니다. 참조 이미지 편집은 Berryon 캔버스에서 하며 입력은 최대 10장입니다.",
          },
        ],
      },
    },
  },
];
