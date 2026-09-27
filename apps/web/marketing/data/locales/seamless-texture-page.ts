import type { MarketingLocale } from "../../lib/i18n";
import type { SeamlessTextureExampleId } from "../seamless-texture-generator";

type GalleryItem = {
  title: string;
  body: string;
  alt: string;
};

type Fact = {
  label: string;
  title: string;
};

export type SeamlessTexturePageCopy = {
  eyebrow: string;
  title: string;
  body: string;
  galleryEyebrow: string;
  galleryTitle: string;
  galleryBody: string;
  galleryFootnote: string;
  repeatLabel: string;
  items: Record<SeamlessTextureExampleId, GalleryItem>;
  useExample: string;
  tryEyebrow: string;
  tryTitle: string;
  tryBody: string;
  tryCta: string;
  localEyebrow: string;
  localTitle: string;
  localBody: string;
  upload: string;
  replace: string;
  source: string;
  tileSize: string;
  make: string;
  making: string;
  repeat: string;
  download: string;
  invalid: string;
  readError: string;
  resultError: string;
  processError: string;
  limitsEyebrow: string;
  limitsTitle: string;
  limitsBody: string;
  facts: readonly [Fact, Fact, Fact, Fact];
  provenanceEyebrow: string;
  provenanceTitle: string;
  provenanceBody: string;
  normalMapTitle: string;
  normalMapBody: string;
  normalMapCta: string;
};

const en: SeamlessTexturePageCopy = {
  eyebrow: "MATERIAL TILES",
  title: "Seamless texture generator",
  body: "Square material surfaces you can judge before you download. Describe a finish, or tile an image you own.",
  galleryEyebrow: "GALLERY",
  galleryTitle: "Four materials you can judge.",
  galleryBody:
    "Orthographic stills only. Look at tile edges, whether the pattern can repeat, and whether the material reads clearly.",
  galleryFootnote:
    "Authored demonstrations for this page. Not verified outputs from a deployed Berryon generation endpoint.",
  repeatLabel: "Authored material still · inspect 3×3 repeat",
  items: {
    "iridescent-woven-fabric": {
      title: "Iridescent woven fabric",
      body: "Judge the weave where opposite edges meet. A repeat should keep the iridescent grain continuous.",
      alt: "Orthographic material still of iridescent woven fabric",
    },
    "cobalt-crackle-terracotta": {
      title: "Cobalt crackle terracotta",
      body: "Follow the crackle across the tile boundary. The glaze should read as one surface, not four corners.",
      alt: "Orthographic material still of cobalt crackle terracotta",
    },
    "bioluminescent-moss-rock": {
      title: "Bioluminescent moss rock",
      body: "Check whether moss clumps or rock ridges stop on one edge. That break is what a repeat will show.",
      alt: "Orthographic material still of bioluminescent moss on rock",
    },
    "recycled-aluminum-waves": {
      title: "Recycled aluminum waves",
      body: "Trace the brushed waves into the next tile. The metal should stay flat and orthographic, without a frame.",
      alt: "Orthographic material still of recycled aluminum with embossed waves",
    },
  },
  useExample: "Inspect in the tile check",
  tryEyebrow: "TRY A SURFACE",
  tryTitle: "Describe a material.",
  tryBody:
    "Name the grain, color, and finish. The runner returns one square image. It does not certify the gallery stills as endpoint outputs.",
  tryCta: "Try a material",
  localEyebrow: "LOCAL TILE CHECK",
  localTitle: "Upload, repeat, inspect.",
  localBody:
    "This browser-only pass offsets a centered square crop and softly blends its center seam. It helps textures repeat, but cannot remove every large object or hard shadow.",
  upload: "Upload image",
  replace: "Replace image",
  source: "Source",
  tileSize: "Tile size",
  make: "Make tileable",
  making: "Making tile…",
  repeat: "3 × 3 repeat preview",
  download: "Download PNG",
  invalid: "Choose a PNG, JPG, or WebP image no larger than 20 MB.",
  readError: "Could not read this image. Try a PNG, JPG, or WebP file.",
  resultError: "Could not prepare the generated result for the local tile check.",
  processError: "Could not make this tile. Try a smaller image or tile size.",
  limitsEyebrow: "LIMITS",
  limitsTitle: "A repeat preview is a check, not a guarantee.",
  limitsBody:
    "Large objects, text, strong shadows, and hard directional features can stay visible at the blended centre seam.",
  facts: [
    { label: "STILLS", title: "Four authored materials" },
    { label: "CHECK", title: "3×3 repeat" },
    { label: "LOCAL PASS", title: "Browser seam blend" },
    { label: "DOWNLOAD", title: "PNG tile" },
  ],
  provenanceEyebrow: "PROVENANCE",
  provenanceTitle: "Read these stills as demonstrations.",
  provenanceBody:
    "The four images are authored material surfaces published for this page. They are not labelled as verified outputs from a deployed Berryon generation endpoint. The tile check runs in your browser.",
  normalMapTitle: "Normal map generator",
  normalMapBody: "Turn a height map into a tangent-space normal map in the browser.",
  normalMapCta: "Open the normal map tool",
};

const zh: SeamlessTexturePageCopy = {
  eyebrow: "材质贴图",
  title: "无缝纹理生成器",
  body: "下载前先判断方形材质表面。描述一种光泽，或把你自己的图片做成可平铺纹理。",
  galleryEyebrow: "图库",
  galleryTitle: "四张可以直接判断的材质。",
  galleryBody: "只有正交材质静帧。看贴图边缘、图案能否重复，以及材质是否读得清楚。",
  galleryFootnote: "这些是为本页制作的示例演示，不是已部署 Berryon 生成接口的已验证输出。",
  repeatLabel: "示例材质静帧 · 查看 3×3 重复",
  items: {
    "iridescent-woven-fabric": {
      title: "虹彩编织面料",
      body: "看相对两边的编织是否接上。重复后，虹彩颗粒应连续，而不是被硬切。",
      alt: "虹彩编织面料的正交材质静帧",
    },
    "cobalt-crackle-terracotta": {
      title: "钴蓝开片陶土",
      body: "沿开片纹看贴图边界。釉面应读成一整块表面，而不是四个角。",
      alt: "钴蓝开片陶土的正交材质静帧",
    },
    "bioluminescent-moss-rock": {
      title: "生物荧光苔藓岩",
      body: "看苔藓团或岩脊是否停在某一条边上。重复时，断开的地方会露出来。",
      alt: "生物荧光苔藓岩的正交材质静帧",
    },
    "recycled-aluminum-waves": {
      title: "再生铝波纹",
      body: "顺着拉丝波纹看到下一格。金属应保持平视、正交，不要出现画框。",
      alt: "再生铝波纹的正交材质静帧",
    },
  },
  useExample: "在平铺检查中查看",
  tryEyebrow: "试一种表面",
  tryTitle: "描述一种材质。",
  tryBody: "写出颗粒、颜色和光泽。生成器返回一张方形图，不会把图库静帧标成已验证的接口输出。",
  tryCta: "试一种材质",
  localEyebrow: "本地平铺检查",
  localTitle: "上传、重复、检查。",
  localBody:
    "这一步只在浏览器中完成：居中裁成正方形、偏移边缘并柔化中央接缝。它能改善重复效果，但不能消除所有大物体或强阴影。",
  upload: "上传图片",
  replace: "更换图片",
  source: "来源",
  tileSize: "纹理尺寸",
  make: "生成平铺纹理",
  making: "正在处理…",
  repeat: "3 × 3 重复预览",
  download: "下载 PNG",
  invalid: "请选择不超过 20 MB 的 PNG、JPG 或 WebP 图片。",
  readError: "无法读取这张图片，请换一张 PNG、JPG 或 WebP。",
  resultError: "无法把生成结果载入本地平铺检查。",
  processError: "无法生成平铺纹理，请尝试更小的图片或尺寸。",
  limitsEyebrow: "限制",
  limitsTitle: "重复预览是检查，不是保证。",
  limitsBody: "大物体、文字、强阴影和方向性明显的结构，仍可能在柔化后的中央接缝处可见。",
  facts: [
    { label: "静帧", title: "四张示例材质" },
    { label: "检查", title: "3×3 重复" },
    { label: "本地处理", title: "浏览器接缝柔化" },
    { label: "下载", title: "PNG 贴图" },
  ],
  provenanceEyebrow: "来源说明",
  provenanceTitle: "这些静帧是演示。",
  provenanceBody:
    "这四张图是为本页发布的示例材质表面，不是已部署 Berryon 生成接口的已验证输出。平铺检查在你的浏览器里运行。",
  normalMapTitle: "法线贴图生成器",
  normalMapBody: "在浏览器里把高度图转成切线空间法线贴图。",
  normalMapCta: "打开法线贴图工具",
};

const ja: SeamlessTexturePageCopy = {
  eyebrow: "素材タイル",
  title: "シームレステクスチャ生成",
  body: "保存前に正方形の素材表面を判断できます。仕上げを書くか、手持ち画像をタイル化します。",
  galleryEyebrow: "ギャラリー",
  galleryTitle: "判断できる4つの素材。",
  galleryBody: "正投影の静物だけです。端のつながり、繰り返し、素材の読み取りを見てください。",
  galleryFootnote:
    "このページ向けの作例です。公開済み Berryon 生成エンドポイントの検証済み出力ではありません。",
  repeatLabel: "作例の素材スチル · 3×3 の繰り返しを確認",
  items: {
    "iridescent-woven-fabric": {
      title: "虹色の織物",
      body: "向かい合う端で織り目がつながるか見てください。繰り返しでも虹色の粒は途切れない方がよいです。",
      alt: "虹色の織物を正投影した素材スチル",
    },
    "cobalt-crackle-terracotta": {
      title: "コバルト釉の陶土",
      body: "貫入をタイルの境界まで追ってください。釉は四隅ではなく、一つの表面として読める必要があります。",
      alt: "コバルト釉の陶土を正投影した素材スチル",
    },
    "bioluminescent-moss-rock": {
      title: "発光する苔岩",
      body: "苔の塊や岩の稜線が一辺で止まっていないか確認してください。その切れ目が繰り返しで見えます。",
      alt: "発光する苔岩を正投影した素材スチル",
    },
    "recycled-aluminum-waves": {
      title: "再生アルミの波模様",
      body: "ヘアラインの波を次のタイルまで追ってください。金属は平面の正投影のまま、枠がない方がよいです。",
      alt: "再生アルミの波模様を正投影した素材スチル",
    },
  },
  useExample: "タイル確認で見る",
  tryEyebrow: "表面を試す",
  tryTitle: "素材を説明する。",
  tryBody:
    "粒子、色、仕上げを書きます。ランナーは正方形を1枚返します。ギャラリーのスチルを検証済み出力とは呼びません。",
  tryCta: "素材を試す",
  localEyebrow: "ローカルタイル確認",
  localTitle: "アップロード、反復、確認。",
  localBody:
    "ブラウザ内で正方形に切り抜き、端をずらして中央の継ぎ目をやわらげます。大きな物体や強い影は残ることがあります。",
  upload: "画像を選択",
  replace: "画像を変更",
  source: "素材",
  tileSize: "タイルサイズ",
  make: "タイル化する",
  making: "処理中…",
  repeat: "3 × 3 繰り返しプレビュー",
  download: "PNGをダウンロード",
  invalid: "20 MB以下のPNG、JPG、WebP画像を選択してください。",
  readError: "画像を読み込めませんでした。PNG、JPG、WebPをお試しください。",
  resultError: "生成結果をローカルタイル確認に読み込めませんでした。",
  processError: "タイルを作成できませんでした。画像またはサイズを小さくしてください。",
  limitsEyebrow: "限界",
  limitsTitle: "繰り返しプレビューは確認であり、保証ではありません。",
  limitsBody:
    "大きな物体、文字、強い影、方向のはっきりした模様は、なだらかにした中央の継ぎ目に残ることがあります。",
  facts: [
    { label: "スチル", title: "4つの作例素材" },
    { label: "確認", title: "3×3 の繰り返し" },
    { label: "ローカル処理", title: "ブラウザで継ぎ目をやわらげる" },
    { label: "保存", title: "PNG タイル" },
  ],
  provenanceEyebrow: "出自",
  provenanceTitle: "これらのスチルは作例です。",
  provenanceBody:
    "4枚は、このページ用に公開した素材表面です。公開済み Berryon 生成エンドポイントの検証済み出力ではありません。タイル確認はこのブラウザ内で動きます。",
  normalMapTitle: "ノーマルマップジェネレーター",
  normalMapBody: "ハイトマップをブラウザ内で接線空間のノーマルマップに変換します。",
  normalMapCta: "ノーマルマップツールを開く",
};

const ko: SeamlessTexturePageCopy = {
  eyebrow: "재질 타일",
  title: "심리스 텍스처 생성기",
  body: "다운로드 전에 정사각형 재질 표면을 판단하세요. 마감을 적거나 내 이미지를 타일로 만듭니다.",
  galleryEyebrow: "갤러리",
  galleryTitle: "판단할 수 있는 네 가지 재질.",
  galleryBody: "정사영 스틸만 있습니다. 타일 가장자리, 반복 가능 여부, 재질이 읽히는지 보세요.",
  galleryFootnote:
    "이 페이지를 위해 만든 예시입니다. 배포된 Berryon 생성 엔드포인트의 검증된 출력이 아닙니다.",
  repeatLabel: "예시 재질 스틸 · 3×3 반복 확인",
  items: {
    "iridescent-woven-fabric": {
      title: "무지갯빛 직조 원단",
      body: "마주 보는 가장자리에서 직조가 이어지는지 보세요. 반복해도 무지갯빛 결은 끊기지 않아야 합니다.",
      alt: "무지갯빛 직조 원단의 정사영 재질 스틸",
    },
    "cobalt-crackle-terracotta": {
      title: "코발트 균열 테라코타",
      body: "균열을 타일 경계까지 따라가 보세요. 유약은 네 모서리가 아니라 하나의 표면으로 읽혀야 합니다.",
      alt: "코발트 균열 테라코타의 정사영 재질 스틸",
    },
    "bioluminescent-moss-rock": {
      title: "발광 이끼 암석",
      body: "이끼 덩어리나 바위 능선이 한 가장자리에서 멈추는지 확인하세요. 그 끊김이 반복에서 드러납니다.",
      alt: "발광 이끼 암석의 정사영 재질 스틸",
    },
    "recycled-aluminum-waves": {
      title: "재생 알루미늄 물결",
      body: "브러시 물결을 다음 타일까지 따라가 보세요. 금속은 프레임 없이 평평한 정사영으로 남아야 합니다.",
      alt: "재생 알루미늄 물결의 정사영 재질 스틸",
    },
  },
  useExample: "타일 확인에서 보기",
  tryEyebrow: "표면 시험",
  tryTitle: "재질을 설명하세요.",
  tryBody:
    "입자, 색, 마감을 적습니다. 러너는 정사각형 한 장을 돌려줍니다. 갤러리 스틸을 검증된 출력으로 부르지 않습니다.",
  tryCta: "재질 시험",
  localEyebrow: "로컬 타일 확인",
  localTitle: "업로드하고, 반복하고, 확인하세요.",
  localBody:
    "브라우저에서 중앙 정사각형을 자르고 가장자리를 옮겨 중앙 이음새를 부드럽게 합니다. 큰 물체나 강한 그림자는 남을 수 있습니다.",
  upload: "이미지 업로드",
  replace: "이미지 교체",
  source: "소스",
  tileSize: "타일 크기",
  make: "타일 만들기",
  making: "처리 중…",
  repeat: "3 × 3 반복 미리보기",
  download: "PNG 다운로드",
  invalid: "20 MB 이하의 PNG, JPG 또는 WebP 이미지를 선택하세요.",
  readError: "이미지를 읽을 수 없습니다. PNG, JPG 또는 WebP를 사용하세요.",
  resultError: "생성 결과를 로컬 타일 확인에 불러올 수 없습니다.",
  processError: "타일을 만들 수 없습니다. 더 작은 이미지나 크기를 사용하세요.",
  limitsEyebrow: "한계",
  limitsTitle: "반복 미리보기는 확인이지, 보장이 아닙니다.",
  limitsBody:
    "큰 물체, 글자, 강한 그림자, 방향이 뚜렷한 무늬는 부드럽게 한 중앙 이음새에 남을 수 있습니다.",
  facts: [
    { label: "스틸", title: "네 가지 예시 재질" },
    { label: "확인", title: "3×3 반복" },
    { label: "로컬 처리", title: "브라우저 이음새 블렌드" },
    { label: "다운로드", title: "PNG 타일" },
  ],
  provenanceEyebrow: "출처",
  provenanceTitle: "이 스틸은 예시입니다.",
  provenanceBody:
    "네 이미지는 이 페이지를 위해 공개한 재질 표면입니다. 배포된 Berryon 생성 엔드포인트의 검증된 출력이 아닙니다. 타일 확인은 브라우저에서 실행됩니다.",
  normalMapTitle: "노멀 맵 생성기",
  normalMapBody: "높이 맵을 브라우저에서 탄젠트 공간 노멀 맵으로 바꿉니다.",
  normalMapCta: "노멀 맵 도구 열기",
};

export const seamlessTexturePageCopy: Record<MarketingLocale, SeamlessTexturePageCopy> = {
  en,
  "zh-CN": zh,
  ja,
  ko,
};
