import { MARKETING_BILLING } from "../lib/format-usd";
import type { MarketingLocale } from "../lib/i18n";
import { MARKETING_PRICES as PRICES } from "../lib/marketing-price";
import { ageFilterSections } from "./age-filter-sections";
import { bigHeadPhotoSlug, getBigHeadPhotoSections } from "./big-head-photo";
import {
  getPhotoRestorationSections,
  getProductPhotographySections,
} from "./commercial-tool-sections";
import { getDesignStyleSections } from "./design-style-tools";
import { baldFilterSections, buzzCutFilterSections, hairColorSections } from "./filter-sections";
import { futureArtSlug, getFutureArtSections } from "./future-art";
import { getPhotoArtSections } from "./photo-art-tools";
import { getRetroPosterSections, retroPosterSlug } from "./retro-geometric-poster";
import { localizedCyanotypeSections } from "./tool-page-cyanotype-sections";
import { localizedEtchingSections } from "./tool-page-etching-sections";
import { localizedLinocutSections } from "./tool-page-linocut-sections";
import { localizedOperationSections } from "./tool-page-operation-locales";
import { localizedSilkscreenSections } from "./tool-page-silkscreen-sections";
import { localizedStippleSections } from "./tool-page-stipple-sections";
import { localizedWoodcutSections } from "./tool-page-woodcut-sections";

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
      body: "Review the suggested prompt direction, model, aspect ratio, and price before running.",
    },
    {
      title: "Canvas handoff",
      body: "Move a useful result into Berryon only after the first generation proves the task direction.",
    },
  ],
  steps: [
    {
      title: "Choose the task",
      body: "Start from the tool page that matches the asset you need.",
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
      title: "Further edits happen in the canvas",
      body: "The tool page is optimized for the first task result. Layered revision belongs in the canvas.",
    },
    {
      title: "Pricing and login",
      body: "AI generation requires an account and a balance, and the price shows before you run. Browser-only utility tools stay free and local.",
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
        title: "Fur and hair",
        body: "Pets and portraits, where the edge is the point.",
      },
      {
        title: "Glass and leaves",
        body: "Drinks, ice, and fine plants.",
      },
      {
        title: "Continue in canvas",
        body: "Keep the PNG and repaint any edge that drops.",
      },
    ],
    steps: [
      {
        title: "Upload one file",
        body: "JPG, PNG, or WebP, up to 20 MB.",
      },
      {
        title: "Run the cutout",
        body: "Sign in and run.",
      },
      {
        title: "Check, then continue",
        body: "Zoom hair, fur, glass, and thin parts, then edit in the Berryon canvas.",
      },
    ],
    limits: [
      {
        title: "Fur halo",
        body: "Bright fur can leave a soft rim. Zoom in.",
      },
      {
        title: "Flyaway hair",
        body: "Loose strands should stay. Repaint any that drop.",
      },
      {
        title: "Thin parts",
        body: "Spokes, cables, and glass rims can thin out.",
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
        body: "Enhance campaign frames and product images when the selected direction needs more usable pixels.",
      },
      {
        title: "Rescue soft source images",
        body: "Use AI image enhancement when browser resize would only enlarge blur and compression artifacts.",
      },
    ],
    steps: [
      {
        title: "Upload one image",
        body: "Choose the selected source image instead of sending every rough candidate through HD Restore.",
      },
      {
        title: "Run AI enhancement",
        body: "Sign in and generate one higher-resolution result from the uploaded source.",
      },
      {
        title: "Compare detail quality",
        body: "Check faces, labels, small type, and texture before treating the enhanced image as final.",
      },
    ],
    limits: [
      {
        title: "Detail is inferred",
        body: "AI image enhancement can invent texture. Review product labels, faces, and fine typography carefully.",
      },
      {
        title: "Resizing and conversion",
        body: "Use browser image tools for local resize or format conversion when no AI enhancement is needed.",
      },
      {
        title: "Best after selection",
        body: "Enhance the strongest candidate and skip the exploratory frames.",
      },
    ],
  },
  "ai-watermark-remover": {
    useCases: [
      {
        title: "Stills you can edit",
        body: "Your own packshots, travel photos, and renders. Files with someone else's watermark are out of scope.",
      },
      {
        title: "No prompt to write",
        body: "Upload once. The removal instruction stays on the server.",
      },
      {
        title: "Then check the fill",
        body: "Covered pixels are inferred. Look at labels and texture before you publish.",
      },
    ],
    steps: [
      {
        title: "Upload a still you may edit",
        body: "Use your own image, a licensed file, or a review export you are allowed to change.",
      },
      {
        title: "Run the cleanup",
        body: "Berryon removes the overlay without a prompt box.",
      },
      {
        title: "Inspect the rebuilt area",
        body: "Compare the fill against the original before you reuse the file.",
      },
    ],
    limits: [
      {
        title: "Other people's marks stay",
        body: "Do not remove stock watermarks, creator signatures, copyright lines, or third-party rights notices.",
      },
      {
        title: "Covered detail is inferred",
        body: "The model rebuilds hidden pixels. Product labels and faces can need a manual pass.",
      },
      {
        title: "Wide marks are harder",
        body: "A small stamp or corner badge cleans up more reliably than a mark covering the subject.",
      },
    ],
  },
  "ai-logo-generator": {
    useCases: [
      {
        title: "Brief-led logo direction",
        body: "Turn a brand name, category, audience, and tone into one concrete logo direction.",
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
        title: "Concept art only",
        body: "Generated logos need originality checks, vector cleanup, and trademark review before public use.",
      },
      {
        title: "Generated type is directional",
        body: "Treat generated typography as a direction. Rebuild wordmarks in a design tool.",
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
        body: "Front, three-quarter, side, and back of the same character, on one sheet.",
      },
      {
        title: "Reference sheet",
        body: "Expression close-ups and a palette sit beside those views.",
      },
      {
        title: "How it works",
        body: `Upload a character you can use, sign in, and generate. One sheet is ${PRICES.characterSheet}. New accounts start with ${MARKETING_BILLING.signupBalance} of balance.`,
      },
    ],
    steps: [
      {
        title: "Upload your character reference",
        body: "Choose a clear image showing the character's face, clothing, accessories, proportions, and colors. No prompt editing is needed on this page.",
      },
      {
        title: "Generate one complete sheet",
        body: "Berryon applies one multi-view direction and returns a single sheet.",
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
        title: "Visual reference only",
        body: "The output is a visual reference sheet. The views are not orthographic, and their alignment is not guaranteed.",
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
        body: "Keep the uploaded subject visible so the finished poster can be compared with the original photo.",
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
        body: "Halftone, ink spread, and simplified shapes remove photographic detail from the source.",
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
        body: "Keep the uploaded subject visible so the finished risograph can be compared with the original photo.",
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
        title: "Risograph only",
        body: "This page makes risograph spot-ink prints with misregistration. Mid-century offset posters have their own vintage poster tool.",
      },
      {
        title: "Print texture changes detail",
        body: "Halftone grain, overprint, and offset layers remove photographic smoothness from the source.",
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
        title: "只做孔版印刷",
        body: "这个页面制作孔版专色和套印错位的印刷成片。二十世纪中叶胶印海报有独立的复古海报工具页。",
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
        title: "リソグラフ専用",
        body: "このページではリソグラフのスポットインクと見当ずれの印刷を作れます。ミッドセンチュリーのオフセットポスターには、ヴィンテージポスター専用ページがあります。",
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
        title: "리소그래프 전용",
        body: "이 페이지는 리소그래프 스팟 잉크와 정합 오차가 있는 인쇄물을 만듭니다. 미드센추리 오프셋 포스터는 빈티지 포스터 전용 도구가 있습니다.",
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

export function getToolPageStandardSections(
  slug: string,
  locale: MarketingLocale,
): ToolPageStandardSections {
  if (slug === retroPosterSlug) return getRetroPosterSections(locale);
  if (slug === bigHeadPhotoSlug) return getBigHeadPhotoSections(locale);
  if (slug === futureArtSlug) return getFutureArtSections(locale);
  if (slug === "ai-age-filter") return ageFilterSections[locale];
  if (slug === "bald-filter") return baldFilterSections[locale];
  if (slug === "buzz-cut-filter") return buzzCutFilterSections[locale];
  if (slug === "ai-hair-color-changer") return hairColorSections[locale];
  if (slug === "ai-product-photography") return getProductPhotographySections(locale);
  if (slug === "photo-restoration") return getPhotoRestorationSections(locale);
  if (locale !== "en" && localizedOperationSections[locale][slug]) {
    return localizedOperationSections[locale][slug];
  }
  const photoArtSections = getPhotoArtSections(slug, locale);
  if (photoArtSections) return photoArtSections;
  const designStyleSections = getDesignStyleSections(slug, locale);
  if (designStyleSections) return designStyleSections;
  if (slug === "ai-vintage-poster-maker") return localizedVintagePosterSections[locale];
  if (slug === "ai-risograph-generator") return localizedRisographSections[locale];
  if (slug === "ai-cyanotype-generator") return localizedCyanotypeSections[locale];
  if (slug === "ai-stipple-generator") return localizedStippleSections[locale];
  if (slug === "ai-woodcut-generator") return localizedWoodcutSections[locale];
  if (slug === "ai-etching-generator") return localizedEtchingSections[locale];
  if (slug === "ai-linocut-generator") return localizedLinocutSections[locale];
  if (slug === "ai-silkscreen-generator") return localizedSilkscreenSections[locale];
  return enSections[slug] ?? defaultSections;
}
