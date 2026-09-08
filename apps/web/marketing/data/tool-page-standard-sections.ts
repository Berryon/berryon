import type { MarketingLocale } from "../lib/i18n";

type StandardSectionItem = {
  body: string;
  title: string;
};

export type ToolPageStandardSections = {
  limits: StandardSectionItem[];
  steps: StandardSectionItem[];
  useCases: StandardSectionItem[];
};

const defaultSections: ToolPageStandardSections = {
  useCases: [
    {
      title: "Focused first result",
      body: "Use this page when you need one credible output before opening a larger editing surface.",
    },
    {
      title: "Prompt and model alignment",
      body: "Review the suggested prompt direction, model, aspect ratio, and credit estimate before running.",
    },
    {
      title: "Canvas handoff",
      body: "Move a useful result into Berryon only after the first generation proves the task direction.",
    },
  ],
  steps: [
    {
      title: "Choose the task",
      body: "Start from the tool page that matches the asset you need, not from a generic generator.",
    },
    {
      title: "Run one pass",
      body: "Sign in, adjust the brief or upload a source image, and generate the first result on the page.",
    },
    {
      title: "Continue only if useful",
      body: "Take the result into canvas for deeper edits, comparison, references, and variant work.",
    },
  ],
  limits: [
    {
      title: "Not a full editor",
      body: "The tool page is optimized for the first task result. Layered revision belongs in the canvas.",
    },
    {
      title: "Credits and login",
      body: "AI generation uses credits and requires an account. Browser-only utility tools stay free and local.",
    },
    {
      title: "Review before export",
      body: "Check text, product identity, subject edges, and motion consistency before using the output.",
    },
  ],
};

const enSections: Record<string, ToolPageStandardSections> = {
  "ai-background-remover": {
    useCases: [
      {
        title: "Transparent product cutouts",
        body: "Remove busy backgrounds from product shots before placing the subject into a new scene or listing.",
      },
      {
        title: "Portrait and subject isolation",
        body: "Separate a foreground subject when the next edit needs a clean PNG-style asset.",
      },
      {
        title: "Quick asset cleanup",
        body: "Run a single removal task without creating a project or opening the full canvas first.",
      },
    ],
    steps: [
      {
        title: "Upload the source image",
        body: "Use a JPG, PNG, or WebP where the subject is visible and not heavily cropped.",
      },
      {
        title: "Generate the cutout",
        body: "Sign in and run the AI background removal task directly from this page.",
      },
      {
        title: "Check the edges",
        body: "Inspect hair, glass, translucent objects, and shadows before using the result downstream.",
      },
    ],
    limits: [
      {
        title: "Hard edges need review",
        body: "Transparent, reflective, or low-contrast subjects can need manual cleanup after removal.",
      },
      {
        title: "No batch mode here",
        body: "This page handles one source image at a time; large batch cleanup belongs in a dedicated tool.",
      },
      {
        title: "Source quality matters",
        body: "Blurred or compressed uploads usually produce weaker subject boundaries.",
      },
    ],
  },
  "ai-image-upscaler": {
    useCases: [
      {
        title: "Sharpen selected outputs",
        body: "Improve a promising generated image before export, review, or canvas refinement.",
      },
      {
        title: "Prepare larger crops",
        body: "Upscale campaign frames and product images when the selected direction needs more usable pixels.",
      },
      {
        title: "Rescue soft source images",
        body: "Use AI upscaling when browser resize would only enlarge blur and compression artifacts.",
      },
    ],
    steps: [
      {
        title: "Upload one image",
        body: "Choose the selected source image instead of sending every rough candidate through upscaling.",
      },
      {
        title: "Run AI enhancement",
        body: "Sign in and generate one higher-resolution result from the uploaded source.",
      },
      {
        title: "Compare detail quality",
        body: "Check faces, labels, small type, and texture before treating the upscale as final.",
      },
    ],
    limits: [
      {
        title: "Detail is inferred",
        body: "AI upscaling can invent texture. Review product labels, faces, and fine typography carefully.",
      },
      {
        title: "Not a format converter",
        body: "Use browser image tools for local resize or format conversion when no AI enhancement is needed.",
      },
      {
        title: "Best after selection",
        body: "Upscale the strongest candidate, not every exploratory frame.",
      },
    ],
  },
  "ai-watermark-remover": {
    useCases: [
      {
        title: "Internal watermark cleanup",
        body: "Remove diagonal operator, timestamp, or internal-preview overlays from screenshots you own or have permission to edit.",
      },
      {
        title: "AI badge cleanup",
        body: "Clean small AI-generated labels or platform badges from permitted outputs while preserving the surrounding pixels.",
      },
      {
        title: "Preview export repair",
        body: "Remove preview-only or proof watermarks from owned exports before opening the full canvas for layout variants.",
      },
    ],
    steps: [
      {
        title: "Upload an editable source",
        body: "Use your own image, licensed asset, internal screenshot, or generated output you have permission to edit.",
      },
      {
        title: "Let Berryon detect the mark",
        body: "Upload once. Berryon identifies diagonal overlays, AI badges, preview marks, and temporary review labels automatically.",
      },
      {
        title: "Review the reconstruction",
        body: "Check repaired pixels around UI text, chart lines, corners, product labels, shadows, and repeated texture before reuse.",
      },
    ],
    limits: [
      {
        title: "Rights notices stay protected",
        body: "This page is not for removing stock-photo watermarks, creator signatures, copyright notices, or third-party ownership marks.",
      },
      {
        title: "Covered detail is inferred",
        body: "The model reconstructs hidden pixels. Important product labels or faces can need manual correction.",
      },
      {
        title: "Large marks are harder",
        body: "Small overlays usually clean up better than marks covering the main subject or complex textures.",
      },
    ],
  },
  "ai-logo-generator": {
    useCases: [
      {
        title: "Brief-led logo direction",
        body: "Turn a brand name, category, audience, and tone into one concrete logo direction instead of a generic image.",
      },
      {
        title: "Logo type exploration",
        body: "Explore modular wordmarks, lettermarks, app icons, badges, landmark typography, and silhouette marks.",
      },
      {
        title: "Canvas-ready mark systems",
        body: "Create a mark, wordmark direction, and restrained palette that can move into Berryon for variants and layout tests.",
      },
    ],
    steps: [
      {
        title: "Write a real brief",
        body: "Include the brand name, category, audience, personality, colors to explore, symbols to avoid, and usage context.",
      },
      {
        title: "Choose the logo type",
        body: "Pick a style that matches the business problem: wordmark, lettermark, app icon, emblem, or symbolic mark.",
      },
      {
        title: "Rebuild before launch",
        body: "Move promising concepts into canvas, redraw final vectors, test monochrome and small sizes, then check originality.",
      },
    ],
    limits: [
      {
        title: "Not final trademark artwork",
        body: "Generated logos need originality checks, vector cleanup, and trademark review before public use.",
      },
      {
        title: "Generated type is directional",
        body: "Treat generated typography as a route, not final lettering. Rebuild wordmarks in a design tool.",
      },
      {
        title: "Do not copy references",
        body: "Use references for type and structure only. Do not ask the model to imitate protected brand marks.",
      },
    ],
  },
  "ai-character-sheet-generator": {
    useCases: [
      {
        title: "Character turnaround",
        body: "Put front, three-quarter, side, and back views on one sheet before illustration, animation, or 3D work begins.",
      },
      {
        title: "Consistency reference",
        body: "Lock the face, silhouette, clothing construction, accessories, and palette before generating scenes or poses.",
      },
      {
        title: "Expression guide",
        body: "Keep a small set of facial expressions beside the body views so later images share the same identity.",
      },
    ],
    steps: [
      {
        title: "Replace the character brief",
        body: "Describe one original character with fixed identity, clothing, accessory, proportion, and color details.",
      },
      {
        title: "Generate one complete sheet",
        body: "Use the prepared multi-view prompt instead of generating each angle as an unrelated image.",
      },
      {
        title: "Audit every panel",
        body: "Compare the face, hair, silhouette, costume seams, accessories, scale, and palette before reusing the sheet.",
      },
    ],
    limits: [
      {
        title: "Consistency still needs review",
        body: "AI can change facial structure, hands, clothing details, or proportions between panels even with a strict prompt.",
      },
      {
        title: "Not a measured turnaround",
        body: "The output is a visual reference sheet, not an orthographic drawing with guaranteed geometric alignment.",
      },
      {
        title: "Original characters only",
        body: "Create characters you own or have permission to develop instead of copying protected character designs.",
      },
    ],
  },
  "photo-to-cartoon": {
    useCases: [
      {
        title: "Chibi avatars",
        body: "Create a playful social avatar with exaggerated proportions and recognizable identity cues.",
      },
      {
        title: "Retro comic panels",
        body: "Redraw a person and their environment with heavy ink, halftone dots, and printed color.",
      },
      {
        title: "Clay stop-motion scenes",
        body: "Rebuild a lifestyle photo as a tactile clay character inside a handmade miniature set.",
      },
    ],
    steps: [
      {
        title: "Upload a clear photo",
        body: "Use a photo where the face, pose, hands, and main scene are visible enough to redraw.",
      },
      {
        title: "Pick an animation direction",
        body: "Choose chibi, retro comic, or claymation based on the visual language you want.",
      },
      {
        title: "Check likeness and details",
        body: "Review the face, hair, pose, hands, clothing, and key background details before reuse.",
      },
    ],
    limits: [
      {
        title: "Likeness is stylized",
        body: "Cartoon results simplify faces and details. Do not treat them as exact identity preservation.",
      },
      {
        title: "Reference quality matters",
        body: "Low-light, blurry, or obstructed uploads usually produce weaker cartoon conversions.",
      },
      {
        title: "One image at a time",
        body: "This page is tuned for a single first result; batch cartoon conversion belongs in a deeper workflow.",
      },
    ],
  },
  "ai-vintage-poster-maker": {
    useCases: [
      {
        title: "Food and still-life posters",
        body: "Turn an everyday fruit, drink, or tabletop photo into a tactile editorial print for social posts and campaigns.",
      },
      {
        title: "Portrait and travel prints",
        body: "Reinterpret a clear portrait or travel frame with a period palette, graphic shapes, and controlled poster type.",
      },
      {
        title: "A real transformation reference",
        body: "Keep the uploaded subject visible so the finished poster can be judged against an honest source image.",
      },
    ],
    steps: [
      {
        title: "Upload one clear photo",
        body: "Choose an image with one strong subject, readable edges, and enough room for a poster composition.",
      },
      {
        title: "Set the print direction",
        body: "Berryon automatically applies the vintage print direction after you upload a photo.",
      },
      {
        title: "Inspect the finished print",
        body: "Check subject fidelity, spelling, color separations, texture, and composition before continuing in canvas.",
      },
    ],
    limits: [
      {
        title: "Typography needs checking",
        body: "Generated lettering can misspell words or distort small type. Keep copy short and review every character.",
      },
      {
        title: "Print texture changes detail",
        body: "Halftone, ink spread, and simplified shapes deliberately remove photographic detail from the source.",
      },
      {
        title: "Use permitted photos",
        body: "Upload only images you own or have permission to transform, especially for portraits and commercial work.",
      },
    ],
  },
  "ai-risograph-generator": {
    useCases: [
      {
        title: "Still-life and food prints",
        body: "Turn fruit, tabletop, or everyday objects into fluorescent zine prints for social posts and editorial mockups.",
      },
      {
        title: "Portrait and street frames",
        body: "Reinterpret a clear portrait, cafe, or fashion photo with pink-and-teal spot inks and visible misregistration.",
      },
      {
        title: "A real transformation reference",
        body: "Keep the uploaded subject visible so the finished risograph can be judged against an honest source image.",
      },
    ],
    steps: [
      {
        title: "Upload one clear photo",
        body: "Choose an image with one strong subject, readable edges, and enough contrast for spot-ink separations.",
      },
      {
        title: "Apply the risograph direction",
        body: "Berryon automatically applies the fluorescent soy-ink, grain, and misregistration direction after you upload a photo.",
      },
      {
        title: "Inspect the finished print",
        body: "Check subject fidelity, ink offsets, grain, and overprint blends before continuing in canvas.",
      },
    ],
    limits: [
      {
        title: "Not a vintage poster",
        body: "This page is for risograph spot inks and misregistration, not mid-century offset posters or headline-heavy campaign type.",
      },
      {
        title: "Print texture changes detail",
        body: "Halftone grain, overprint, and offset layers deliberately remove photographic smoothness from the source.",
      },
      {
        title: "Use permitted photos",
        body: "Upload only images you own or have permission to transform, especially for portraits and commercial work.",
      },
    ],
  },
  "ai-cyanotype-generator": {
    useCases: [
      {
        title: "Lace and architecture photograms",
        body: "Turn a window, facade, or lace silhouette into a Prussian-blue UV print for editorial posts and studio references.",
      },
      {
        title: "Botanical and still-life blueprints",
        body: "Reinterpret ferns, leaves, shells, or glassware as pale silhouettes on handmade cyanotype paper.",
      },
      {
        title: "A real transformation reference",
        body: "Keep the uploaded subject visible so the finished cyanotype can be judged against an honest source image.",
      },
    ],
    steps: [
      {
        title: "Upload one clear photo",
        body: "Choose an image with one strong silhouette, readable edges, and enough contrast for a photogram.",
      },
      {
        title: "Apply the cyanotype direction",
        body: "Berryon automatically applies the Prussian-blue photogram direction after you upload a photo.",
      },
      {
        title: "Inspect the finished print",
        body: "Check silhouette fidelity, paper grain, chemical wash, and contrast before continuing in canvas.",
      },
    ],
    limits: [
      {
        title: "Not a vintage poster",
        body: "This page is for cyanotype photograms and blueprint blue, not mid-century offset posters or fluorescent risograph inks.",
      },
      {
        title: "Photogram texture changes detail",
        body: "Chemical wash, paper grain, and high-contrast silhouettes deliberately remove photographic smoothness from the source.",
      },
      {
        title: "Use permitted photos",
        body: "Upload only images you own or have permission to transform, especially for portraits and commercial work.",
      },
    ],
  },
};

const localizedVintagePosterSections: Record<MarketingLocale, ToolPageStandardSections> = {
  en: enSections["ai-vintage-poster-maker"],
  "zh-CN": {
    useCases: [
      {
        title: "食物与静物海报",
        body: "把水果、饮品或桌面静物照片转成适合社媒与活动传播的复古印刷成片。",
      },
      {
        title: "人像与旅行印刷画",
        body: "用年代配色、图形化造型和克制字体重新演绎清晰的人像或旅行照片。",
      },
      { title: "可核对的真实转换", body: "原始上传图始终保留，方便把生成海报与真实来源逐项比较。" },
    ],
    steps: [
      { title: "上传一张清晰照片", body: "选择主体明确、边缘易读，并有足够版式空间的图片。" },
      {
        title: "设定印刷方向",
        body: "照片上传后，Berryon 会自动应用复古印刷方向。",
      },
      { title: "检查最终成片", body: "进入画布前检查主体、拼写、分色、纹理与构图是否可信。" },
    ],
    limits: [
      { title: "文字必须复核", body: "生成字体可能出现错字或小字变形，文案应尽量短，并逐字检查。" },
      { title: "印刷纹理会损失细节", body: "网点、油墨扩散和简化色块会主动删除原照片中的细节。" },
      {
        title: "只使用有权处理的照片",
        body: "尤其涉及人像和商业用途时，只上传自己拥有或获准转换的图片。",
      },
    ],
  },
  ja: {
    useCases: [
      {
        title: "料理と静物のポスター",
        body: "果物、飲み物、テーブルフォトを、SNS やキャンペーン向けの触感ある印刷作品に変換します。",
      },
      {
        title: "人物と旅のプリント",
        body: "時代の配色、グラフィックな形、控えめな文字組みで人物や旅の写真を再解釈します。",
      },
      {
        title: "比較できる変換",
        body: "元画像を残し、完成ポスターを実際の入力写真と見比べられます。",
      },
    ],
    steps: [
      {
        title: "鮮明な写真を追加",
        body: "主役が明確で輪郭を読みやすく、ポスター構成の余白がある画像を選びます。",
      },
      {
        title: "印刷の方向性を設定",
        body: "写真をアップロードすると、Berryon がヴィンテージ印刷の方向性を自動で適用します。",
      },
      {
        title: "完成した印刷表現を確認",
        body: "被写体、綴り、色分解、質感、構図を確認してからキャンバスへ進みます。",
      },
    ],
    limits: [
      {
        title: "文字は必ず確認",
        body: "生成文字には誤字や小さな文字の崩れがあり得ます。文言を短くし、1 文字ずつ確認してください。",
      },
      {
        title: "印刷質感は細部を変える",
        body: "網点、インクのにじみ、単純化した形により、写真の細部は意図的に減ります。",
      },
      {
        title: "使用許可のある写真のみ",
        body: "人物や商用利用では、所有または変換許可のある写真だけを使用してください。",
      },
    ],
  },
  ko: {
    useCases: [
      {
        title: "음식과 정물 포스터",
        body: "과일, 음료, 테이블 사진을 소셜 게시물과 캠페인에 쓸 수 있는 인쇄물로 바꾸세요.",
      },
      {
        title: "인물과 여행 프린트",
        body: "시대감 있는 색상, 그래픽 형태, 절제된 타이포그래피로 인물이나 여행 사진을 재해석하세요.",
      },
      {
        title: "비교 가능한 변환",
        body: "원본 업로드를 유지해 완성 포스터를 실제 입력 사진과 비교할 수 있습니다.",
      },
    ],
    steps: [
      {
        title: "선명한 사진 업로드",
        body: "주제가 분명하고 가장자리가 잘 보이며 포스터 구성을 위한 여백이 있는 이미지를 선택하세요.",
      },
      {
        title: "인쇄 방향 설정",
        body: "사진을 업로드하면 Berryon이 빈티지 인쇄 방향을 자동으로 적용합니다.",
      },
      {
        title: "완성 인쇄물 확인",
        body: "캔버스로 이동하기 전에 피사체, 철자, 색 분판, 질감, 구도를 확인하세요.",
      },
    ],
    limits: [
      {
        title: "글자는 반드시 확인",
        body: "생성된 글자는 철자가 틀리거나 작은 글자가 왜곡될 수 있습니다. 문구를 짧게 쓰고 한 글자씩 확인하세요.",
      },
      {
        title: "인쇄 질감은 디테일을 바꿉니다",
        body: "하프톤, 잉크 번짐, 단순화한 형태는 원본 사진의 디테일을 의도적으로 줄입니다.",
      },
      {
        title: "허용된 사진만 사용",
        body: "특히 인물과 상업 작업에는 소유했거나 변환 권한이 있는 사진만 업로드하세요.",
      },
    ],
  },
};

const localizedRisographSections: Record<MarketingLocale, ToolPageStandardSections> = {
  en: enSections["ai-risograph-generator"],
  "zh-CN": {
    useCases: [
      {
        title: "静物与食物印刷",
        body: "把水果、桌面或日常物件转成适合社媒和编辑样稿的荧光独立刊物印刷。",
      },
      {
        title: "人像与街景成片",
        body: "用粉青专色和可见套印错位重新演绎清晰的人像、咖啡馆或穿搭照片。",
      },
      {
        title: "可核对的真实转换",
        body: "原始上传图始终保留，方便把孔版印刷成片与真实来源逐项比较。",
      },
    ],
    steps: [
      { title: "上传一张清晰照片", body: "选择主体明确、边缘易读，并有足够反差做专色分色的图片。" },
      {
        title: "应用孔版印刷方向",
        body: "照片上传后，Berryon 会自动应用荧光大豆油墨、颗粒和套印错位方向。",
      },
      { title: "检查最终成片", body: "进入画布前检查主体、油墨错位、颗粒与叠印混合是否可信。" },
    ],
    limits: [
      {
        title: "不是复古海报",
        body: "这个页面面向孔版专色和套印错位，不是中世纪胶印海报或大标题广告字体。",
      },
      {
        title: "印刷纹理会损失细节",
        body: "网点颗粒、叠印和错位图层会主动去掉原照片中的光滑质感。",
      },
      {
        title: "只使用有权处理的照片",
        body: "尤其涉及人像和商业用途时，只上传自己拥有或获准转换的图片。",
      },
    ],
  },
  ja: {
    useCases: [
      {
        title: "静物とフードの印刷",
        body: "果物、テーブルフォト、日常の物を SNS や編集用の蛍光ジン印刷に変換します。",
      },
      {
        title: "人物と街のプリント",
        body: "ピンクとティールのスポットインクと見当ずれで、人物、カフェ、ファッション写真を再解釈します。",
      },
      {
        title: "比較できる変換",
        body: "元画像を残し、完成したリソグラフを実際の入力写真と見比べられます。",
      },
    ],
    steps: [
      {
        title: "鮮明な写真を追加",
        body: "主役が明確で輪郭を読みやすく、スポットインク分解に十分なコントラストがある画像を選びます。",
      },
      {
        title: "リソグラフの方向性を適用",
        body: "写真をアップロードすると、Berryon が蛍光大豆インク、粒状感、見当ずれの方向性を自動で適用します。",
      },
      {
        title: "完成した印刷表現を確認",
        body: "被写体、インクのずれ、粒状感、重ね刷りを確認してからキャンバスへ進みます。",
      },
    ],
    limits: [
      {
        title: "ヴィンテージポスターではない",
        body: "このページはリソグラフのスポットインクと見当ずれ向けで、ミッドセンチュリーのオフセットポスターや見出し文字ではありません。",
      },
      {
        title: "印刷質感は細部を変える",
        body: "ハーフトーン粒状感、重ね刷り、見当ずれにより、写真の滑らかさは意図的に減ります。",
      },
      {
        title: "使用許可のある写真のみ",
        body: "人物や商用利用では、所有または変換許可のある写真だけを使用してください。",
      },
    ],
  },
  ko: {
    useCases: [
      {
        title: "정물과 음식 인쇄",
        body: "과일, 테이블, 일상 사물을 소셜 게시물과 편집용 형광 진 인쇄로 바꾸세요.",
      },
      {
        title: "인물과 거리 프린트",
        body: "핑크와 틸 스팟 잉크, 보이는 정합 오차로 인물, 카페, 패션 사진을 재해석하세요.",
      },
      {
        title: "비교 가능한 변환",
        body: "원본 업로드를 유지해 완성 리소그래프를 실제 입력 사진과 비교할 수 있습니다.",
      },
    ],
    steps: [
      {
        title: "선명한 사진 업로드",
        body: "주제가 분명하고 가장자리가 잘 보이며 스팟 잉크 분판에 충분한 대비가 있는 이미지를 선택하세요.",
      },
      {
        title: "리소그래프 방향 적용",
        body: "사진을 업로드하면 Berryon이 형광 대두 잉크, 입자, 정합 오차 방향을 자동으로 적용합니다.",
      },
      {
        title: "완성 인쇄물 확인",
        body: "캔버스로 이동하기 전에 피사체, 잉크 어긋남, 입자, 오버프린트를 확인하세요.",
      },
    ],
    limits: [
      {
        title: "빈티지 포스터가 아닙니다",
        body: "이 페이지는 리소그래프 스팟 잉크와 정합 오차용이며, 미드센추리 오프셋 포스터나 큰 제목 캠페인 글자가 아닙니다.",
      },
      {
        title: "인쇄 질감은 디테일을 바꿉니다",
        body: "하프톤 입자, 오버프린트, 오프셋 레이어는 원본 사진의 매끈함을 의도적으로 줄입니다.",
      },
      {
        title: "허용된 사진만 사용",
        body: "특히 인물과 상업 작업에는 소유했거나 변환 권한이 있는 사진만 업로드하세요.",
      },
    ],
  },
};

const localizedCyanotypeSections: Record<MarketingLocale, ToolPageStandardSections> = {
  en: enSections["ai-cyanotype-generator"],
  "zh-CN": {
    useCases: [
      {
        title: "蕾丝与建筑光影图",
        body: "把窗景、立面或蕾丝剪影转成适合编辑内容和工作室参考的普鲁士蓝紫外晒印。",
      },
      {
        title: "植物与静物蓝图",
        body: "用手工蓝晒纸上的浅色剪影重新演绎蕨类、叶片、贝壳或玻璃器皿。",
      },
      {
        title: "可核对的真实转换",
        body: "原始上传图始终保留，方便把蓝晒成片与真实来源逐项比较。",
      },
    ],
    steps: [
      { title: "上传一张清晰照片", body: "选择剪影明确、边缘易读，并有足够反差做光影图的图片。" },
      {
        title: "应用蓝晒方向",
        body: "照片上传后，Berryon 会自动应用普鲁士蓝光影图方向。",
      },
      { title: "检查最终成片", body: "进入画布前检查剪影、纸纹、化学冲洗与对比是否可信。" },
    ],
    limits: [
      {
        title: "不是复古海报",
        body: "这个页面面向蓝晒光影图和蓝图纸蓝色，不是中世纪胶印海报或荧光孔版油墨。",
      },
      {
        title: "光影图纹理会损失细节",
        body: "化学冲洗、纸纹和高反差剪影会主动去掉原照片中的光滑质感。",
      },
      {
        title: "只使用有权处理的照片",
        body: "尤其涉及人像和商业用途时，只上传自己拥有或获准转换的图片。",
      },
    ],
  },
  ja: {
    useCases: [
      {
        title: "レースと建築のフォトグラム",
        body: "窓、ファサード、レースのシルエットを、編集投稿やスタジオ参照向けのプルシアンブルー紫外線プリントに変換します。",
      },
      {
        title: "植物と静物のブループリント",
        body: "シダ、葉、貝殻、ガラス器を手漉きサイアノタイプ紙上の淡いシルエットとして再解釈します。",
      },
      {
        title: "比較できる変換",
        body: "元画像を残し、完成したサイアノタイプを実際の入力写真と見比べられます。",
      },
    ],
    steps: [
      {
        title: "鮮明な写真を追加",
        body: "シルエットが明確で輪郭を読みやすく、フォトグラムに十分なコントラストがある画像を選びます。",
      },
      {
        title: "サイアノタイプの方向性を適用",
        body: "写真をアップロードすると、Berryon がプルシアンブルーのフォトグラム方向性を自動で適用します。",
      },
      {
        title: "完成した印刷表現を確認",
        body: "シルエット、紙目、薬品ウォッシュ、コントラストを確認してからキャンバスへ進みます。",
      },
    ],
    limits: [
      {
        title: "ヴィンテージポスターではない",
        body: "このページはサイアノタイプのフォトグラムと青写真の青向けで、ミッドセンチュリーのオフセットポスターや蛍光リソグラフインクではありません。",
      },
      {
        title: "フォトグラム質感は細部を変える",
        body: "薬品ウォッシュ、紙目、高コントラストのシルエットにより、写真の滑らかさは意図的に減ります。",
      },
      {
        title: "使用許可のある写真のみ",
        body: "人物や商用利用では、所有または変換許可のある写真だけを使用してください。",
      },
    ],
  },
  ko: {
    useCases: [
      {
        title: "레이스와 건축 포토그램",
        body: "창, 입면, 레이스 실루엣을 편집 게시물과 스튜디오 참조용 프러시안 블루 자외선 인화로 바꾸세요.",
      },
      {
        title: "식물과 정물 블루프린트",
        body: "고사리, 잎, 조개, 유리그릇을 수제 시아노타입 용지 위의 옅은 실루엣으로 재해석하세요.",
      },
      {
        title: "비교 가능한 변환",
        body: "원본 업로드를 유지해 완성 시아노타입을 실제 입력 사진과 비교할 수 있습니다.",
      },
    ],
    steps: [
      {
        title: "선명한 사진 업로드",
        body: "실루엣이 분명하고 가장자리가 잘 보이며 포토그램에 충분한 대비가 있는 이미지를 선택하세요.",
      },
      {
        title: "시아노타입 방향 적용",
        body: "사진을 업로드하면 Berryon이 프러시안 블루 포토그램 방향을 자동으로 적용합니다.",
      },
      {
        title: "완성 인화물 확인",
        body: "캔버스로 이동하기 전에 실루엣, 종이결, 화학 워시, 대비를 확인하세요.",
      },
    ],
    limits: [
      {
        title: "빈티지 포스터가 아닙니다",
        body: "이 페이지는 시아노타입 포토그램과 청사진 블루용이며, 미드센추리 오프셋 포스터나 형광 리소그래프 잉크가 아닙니다.",
      },
      {
        title: "포토그램 질감은 디테일을 바꿉니다",
        body: "화학 워시, 종이결, 고대비 실루엣은 원본 사진의 매끈함을 의도적으로 줄입니다.",
      },
      {
        title: "허용된 사진만 사용",
        body: "특히 인물과 상업 작업에는 소유했거나 변환 권한이 있는 사진만 업로드하세요.",
      },
    ],
  },
};

export function getToolPageStandardSections(
  slug: string,
  locale: MarketingLocale,
): ToolPageStandardSections {
  if (slug === "ai-vintage-poster-maker") return localizedVintagePosterSections[locale];
  if (slug === "ai-risograph-generator") return localizedRisographSections[locale];
  if (slug === "ai-cyanotype-generator") return localizedCyanotypeSections[locale];
  return enSections[slug] ?? defaultSections;
}
