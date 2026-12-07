import type { MarketingLocale } from "../../lib/i18n";

export const normalMapRoute = "/normal-map-generator";

/** Gallery normals: createNormalMap strength 0.022, blur 1, invertX false, invertY true. */
export const normalMapProofSettings = {
  strength: 0.022,
  blur: 1,
  invertX: false,
  invertY: true,
} as const;

export const normalMapProofs = [
  {
    id: "stone",
    src: "/normal-map-generator/weathered-stone-source.webp",
    normal: "/normal-map-generator/weathered-stone-normal.webp",
    lit: "/normal-map-generator/weathered-stone-lit.webp",
    sourceWidth: 640,
    sourceHeight: 640,
    normalWidth: 512,
    normalHeight: 512,
  },
  {
    id: "brick",
    src: "/normal-map-generator/clay-brick-source.webp",
    normal: "/normal-map-generator/clay-brick-normal.webp",
    lit: "/normal-map-generator/clay-brick-lit.webp",
    sourceWidth: 640,
    sourceHeight: 640,
    normalWidth: 512,
    normalHeight: 512,
  },
  {
    id: "wood",
    src: "/normal-map-generator/oak-grain-source.webp",
    normal: "/normal-map-generator/oak-grain-normal.webp",
    lit: "/normal-map-generator/oak-grain-lit.webp",
    sourceWidth: 640,
    sourceHeight: 640,
    normalWidth: 512,
    normalHeight: 512,
  },
  {
    id: "leather",
    src: "/normal-map-generator/leather-grain-source.webp",
    normal: "/normal-map-generator/leather-grain-normal.webp",
    lit: "/normal-map-generator/leather-grain-lit.webp",
    sourceWidth: 640,
    sourceHeight: 640,
    normalWidth: 512,
    normalHeight: 512,
  },
] as const;

export const normalMapStudies = {
  strengthLow: "/normal-map-generator/brick-strength-low.webp",
  strengthHigh: "/normal-map-generator/brick-strength-high.webp",
  blurOff: "/normal-map-generator/brick-blur-off.webp",
  blurOn: "/normal-map-generator/brick-blur-on.webp",
  openglNormal: "/normal-map-generator/clay-brick-normal.webp",
  directxNormal: "/normal-map-generator/brick-directx-normal.webp",
  openglLit: "/normal-map-generator/brick-opengl-lit.webp",
  directxLit: "/normal-map-generator/brick-directx-lit.webp",
  openglGreen: "/normal-map-generator/brick-opengl-green.webp",
  directxGreen: "/normal-map-generator/brick-directx-green.webp",
  photoWidth: 640,
  photoHeight: 640,
  normalWidth: 512,
  normalHeight: 512,
} as const;

const en = {
  title: "Normal Map Generator",
  seoTitle: "Free Normal Map Generator from Any Image",
  description:
    "Turn a photo or height map into an OpenGL or DirectX normal map in your browser. Nothing is uploaded. Tune strength, then download a PNG.",
  eyebrow: "FREE · IN YOUR BROWSER",
  start: "Create a normal map",
  editorTitle: "From height to surface detail.",
  editorBody:
    "Use a grayscale height map for predictable results. Color photos are interpreted from luminance only.",
  upload: "Choose height map",
  replace: "Replace image",
  examples: "Try an example",
  fileHint: "PNG, JPG or WebP · up to 20 MB · stays in your browser",
  strength: "Strength",
  strengthHint: "Increase for steeper-looking surface detail.",
  blur: "Blur detail",
  blurHint: "Smooth noisy height changes before conversion.",
  invertX: "Invert X",
  invertXHint: "Flip the red channel's direction.",
  invertY: "Invert Y",
  invertYHint: "Off: DirectX (−Y). On: OpenGL (+Y), including Blender.",
  normal: "Normal map",
  source: "Height map",
  shaded: "Shaded preview",
  empty: "Upload a height map to see the normal map.",
  download: "Download PNG",
  outputLimit:
    "Normal-map previews and PNG exports are resized to about 2 megapixels for large images.",
  usageTitle: "Using this normal map",
  inputTitle: "Start with a height map",
  inputBody:
    "Use grayscale: white is raised and black is lower. Photo lighting and shadows can become false bumps because brightness is treated as height, not recovered geometry.",
  outputTitle: "What you get",
  outputBody:
    "Download a PNG normal map to change how light shades a surface. The preview uses one light, not a full material simulation. It does not change the mesh silhouette or export geometry, roughness, or color.",
  blenderTitle: "Blender",
  blenderBody:
    "Turn Invert Y on and leave Invert X off. Set the PNG Image Texture to Non-Color, connect it to a Normal Map node in Tangent space, then connect that node to the Principled BSDF Normal input.",
  blenderLink: "Blender Normal Map documentation",
  privacy: "Everything runs locally in this browser. No login, uploads or credits.",
  invalid: "Choose a PNG, JPG or WebP image no larger than 20 MB.",
  error: "This image could not be processed. Try a smaller image.",
  exampleLabels: ["Weathered stone", "Clay brick", "Oak grain", "Leather grain"],
  proofTitle: "What the normal map does",
  proofNote:
    "Each map is computed in this browser from the photo's luminance. Settings: strength 0.022, blur 1, OpenGL Y. The lit still is one raking light on a flat plane.",
  photo: "Photo",
  lit: "Lit preview",
  dragHint: "Drag the stone preview to move the light.",
  materials: [
    {
      name: "Weathered stone",
      caption: "Pits and cracks in the limestone become slopes.",
    },
    {
      name: "Clay brick",
      caption: "Darker mortar reads as a recess between bricks.",
    },
    {
      name: "Oak grain",
      caption: "Dark grain lines become grooves under the light.",
    },
    {
      name: "Leather grain",
      caption: "Pores and creases catch the raking light.",
    },
  ],
  stepsTitle: "How to make a normal map",
  steps: [
    {
      title: "Add an image",
      body: "PNG, JPG, or WebP stays in this browser. Nothing is uploaded.",
    },
    {
      title: "Set strength, blur, and Y",
      body: "Invert Y on is OpenGL, including Blender. Off is DirectX.",
    },
    {
      title: "Download the PNG",
      body: "Use it as a tangent-space normal map. It does not move the mesh.",
    },
  ],
  settingsTitle: "What the controls change",
  settingsBody:
    "Same brick photo, one control at a time. Strength scales the slope. Blur smooths luminance before the conversion. Invert X flips red. Invert Y flips green.",
  strengthLow: "Strength 0.004",
  strengthHigh: "Strength 0.048",
  blurOff: "Blur 0",
  blurOn: "Blur 4",
  conventionTitle: "OpenGL vs DirectX",
  conventionBody:
    "The green channel is the Y axis. DirectX points it down; OpenGL, including Blender, points it up. The gray row is only that channel. The lit row uses the same overhead light, so the relief reverses.",
  opengl: "OpenGL · invert Y on",
  directx: "DirectX · invert Y off",
  green: "Green channel",
  enginesTitle: "In Blender, Unity, and Unreal",
  unityTitle: "Unity",
  unityBody:
    "Unity expects OpenGL-style tangent normals: red right, green up. Export with Invert Y on, then set Texture Type to Normal map. A DirectX export needs Flip Green Channel on that texture.",
  unrealTitle: "Unreal",
  unrealBody:
    "Unreal expects DirectX normals, green down. Export with Invert Y off, set the texture compression to Normalmap, and plug it into the material Normal pin. Flip the green channel there if the relief is upside down.",
  faqTitle: "Questions",
  faqs: [
    {
      question: "How is a normal map different from a bump or height map?",
      answer:
        "A height map stores elevation in grayscale. A normal map stores a surface direction in the red, green, and blue channels, so lighting can follow the slope. This page derives that direction from brightness. It does not displace the mesh or change the silhouette.",
    },
    {
      question: "Does it work from a photo?",
      answer:
        "Yes. Brightness is treated as height. A flat-lit photo or a grayscale height map is the predictable input. Cast shadows, highlights, and printed color can become false bumps.",
    },
    {
      question: "Will the result tile as a seamless texture?",
      answer:
        "Only if the source already tiles. This tool does not remove seams. Make a tile in the seamless texture generator, then convert that image here.",
    },
    {
      question: "Is the image uploaded?",
      answer:
        "No. Conversion, the shaded preview, and the PNG download all run locally in your browser. There is no login and no credit charge.",
    },
    {
      question: "Is the normal map made by an AI model?",
      answer:
        "No. Each pixel comes from the brightness of its neighbors, then strength, blur, and the X/Y flips. It is an image process, not a generated texture.",
    },
  ],
  relatedTitle: "Keep going",
  seamlessTitle: "Seamless texture generator",
  seamlessBody: "Make a repeating tile, then turn it into a normal map here.",
  toolsTitle: "Image tools",
  toolsBody: "The rest of the image toolkit, including the other browser utilities.",
};

export type NormalMapCopy = typeof en;

export const normalMapExamples = normalMapProofs.map((proof, index) => ({
  src: proof.src,
  result: proof.normal,
  label: en.exampleLabels[index] ?? proof.id,
}));

export const normalMapCopy: Record<MarketingLocale, NormalMapCopy> = {
  en,
  "zh-CN": {
    ...en,
    title: "法线贴图生成器",
    seoTitle: "免费法线贴图生成器｜任意图片，不上传",
    description:
      "免费在线法线贴图生成与图片转法线贴图工具：在浏览器本地把照片或高度图转为 OpenGL 或 DirectX 法线贴图，无需上传原图，调强度后直接下载 PNG。",
    eyebrow: "免费 · 在浏览器内完成",
    start: "生成法线贴图",
    editorTitle: "从高度到表面细节。",
    editorBody: "灰度高度图结果最可预测；彩色照片只会按亮度推断高度。",
    upload: "选择高度图",
    replace: "更换图片",
    examples: "试试示例",
    fileHint: "PNG、JPG 或 WebP · 不超过 20 MB · 不上传",
    strength: "强度",
    strengthHint: "调高可让表面细节看起来更陡峭。",
    blur: "模糊细节",
    blurHint: "转换前平滑高度图中的噪点。",
    invertX: "反转 X",
    invertXHint: "反转红色通道的方向。",
    invertY: "反转 Y",
    invertYHint: "关闭：DirectX（−Y）；开启：OpenGL（+Y），包括 Blender。",
    normal: "法线贴图",
    source: "高度图",
    shaded: "光照预览",
    empty: "上传高度图后即可查看法线贴图。",
    download: "下载 PNG",
    outputLimit: "大图生成的法线贴图预览及 PNG 导出会缩小至约 200 万像素。",
    usageTitle: "如何使用这张法线贴图",
    inputTitle: "从高度图开始",
    inputBody:
      "使用灰度图：白色表示凸起，黑色表示较低处。工具把亮度当作高度，不会还原真实几何；照片中的光照和阴影可能变成错误的凹凸。",
    outputTitle: "输出内容",
    outputBody:
      "下载 PNG 法线贴图以改变表面的受光效果。光照预览仅使用单个光源，并非完整材质模拟。它不会改变模型轮廓，也不会导出几何、粗糙度或颜色贴图。",
    blenderTitle: "Blender",
    blenderBody:
      "开启“反转 Y”，保持“反转 X”关闭。将 PNG 图像纹理设为 Non-Color，连接到 Tangent 空间的 Normal Map 节点，再连接到 Principled BSDF 的 Normal 输入。",
    blenderLink: "Blender 法线贴图文档",
    privacy: "所有处理都在当前浏览器本地完成，无需登录、上传或积分。",
    invalid: "请选择不超过 20 MB 的 PNG、JPG 或 WebP 图片。",
    error: "无法处理这张图片，请尝试较小的图片。",
    exampleLabels: ["风化石墙", "红砖墙", "橡木木纹", "皮革粒面"],
    proofTitle: "法线贴图看起来是什么样",
    proofNote:
      "每张法线都由这张照片的亮度在浏览器内算出。参数：强度 0.022、模糊 1、OpenGL 的 Y。光照图是平面上的一盏侧光。",
    photo: "照片",
    lit: "光照效果",
    dragHint: "拖动石墙预览可以移动光源。",
    materials: [
      { name: "风化石墙", caption: "石灰岩上的坑洼和裂缝会变成坡度。" },
      { name: "红砖墙", caption: "更深的灰缝会被看成砖块之间的凹槽。" },
      { name: "橡木木纹", caption: "深色木纹在光照下变成沟槽。" },
      { name: "皮革粒面", caption: "毛孔和细褶会接住侧光。" },
    ],
    stepsTitle: "三步生出法线贴图",
    steps: [
      { title: "加入图片", body: "PNG、JPG 或 WebP 只留在这个浏览器里，不会上传。" },
      {
        title: "调节强度、模糊和 Y",
        body: "开启反转 Y 是 OpenGL，包括 Blender。关闭则是 DirectX。",
      },
      { title: "下载 PNG", body: "当作切线空间法线贴图使用。它不会移动模型。" },
    ],
    settingsTitle: "强度、模糊和轴向反转",
    settingsBody:
      "同一张砖墙，每次只改一项。强度放大坡度，模糊先平滑亮度。反转 X 翻转红色，反转 Y 翻转绿色。",
    strengthLow: "强度 0.004",
    strengthHigh: "强度 0.048",
    blurOff: "模糊 0",
    blurOn: "模糊 4",
    conventionTitle: "OpenGL 与 DirectX",
    conventionBody:
      "绿色通道是 Y 轴。DirectX 朝下，OpenGL（包括 Blender）朝上。灰色那一行只有绿色通道。光照那一行用同一盏顶光，所以凹凸会反过来。",
    opengl: "OpenGL · 开启反转 Y",
    directx: "DirectX · 关闭反转 Y",
    green: "绿色通道",
    enginesTitle: "在 Blender、Unity、Unreal 里使用",
    unityTitle: "Unity",
    unityBody:
      "Unity 期望 OpenGL 切线法线：红向右、绿向上。导出时开启反转 Y，再把纹理类型设为 Normal map。若导出的是 DirectX，请在该纹理上打开 Flip Green Channel。",
    unrealTitle: "Unreal",
    unrealBody:
      "Unreal 期望 DirectX 法线，绿色朝下。关闭反转 Y 后导出，把纹理压缩设为 Normalmap，接到材质的 Normal。凹凸反了就在该纹理上翻转绿色通道。",
    faqTitle: "常见问题",
    faqs: [
      {
        question: "法线贴图和凹凸 / 高度图有什么区别？",
        answer:
          "高度图用灰度记录高低。法线贴图用红、绿、蓝记录表面方向，光照才能顺着坡度变化。本页从亮度推算方向，不会位移网格，也不会改变轮廓。",
      },
      {
        question: "用照片可以吗？",
        answer:
          "可以。亮度会被当成高度。平光照片或灰度高度图最稳定。投影、高光和印刷颜色可能变成错误的凹凸。",
      },
      {
        question: "结果会是无缝贴图吗？",
        answer:
          "只有原图本身可以无接缝平铺时才会。这个工具不消除接缝。先用无缝纹理生成器做平铺图，再拿到这里转换。",
      },
      {
        question: "图片会上传吗？",
        answer: "不会。转换、光照预览和 PNG 下载都在你的浏览器里完成，无需登录，也不消耗积分。",
      },
      {
        question: "法线贴图是 AI 模型生成的吗？",
        answer:
          "不是。每个像素来自相邻像素的亮度，再经过强度、模糊和 X/Y 翻转。这是图像处理，不是生成一张新纹理。",
      },
    ],
    relatedTitle: "接着用",
    seamlessTitle: "无缝纹理生成器",
    seamlessBody: "先做一张可平铺的纹理，再在这里转成法线贴图。",
    toolsTitle: "图片工具",
    toolsBody: "其余图片工具，包括其他在浏览器里运行的实用工具。",
  },
  ja: {
    ...en,
    title: "ノーマルマップジェネレーター",
    seoTitle: "無料ノーマルマップ生成｜画像からブラウザ内",
    description:
      "写真やハイトマップを、ブラウザ内で OpenGL または DirectX のノーマルマップに変換。アップロードしません。強度を調整して PNG を保存できます。",
    eyebrow: "無料 · ブラウザ内で処理",
    start: "ノーマルマップを作成",
    editorTitle: "高さを表面ディテールへ。",
    editorBody:
      "予測しやすい結果にはグレースケールの高さマップを使ってください。カラー写真は明るさだけで解釈されます。",
    upload: "高さマップを選択",
    replace: "画像を変更",
    examples: "サンプルを試す",
    fileHint: "PNG、JPG、WebP · 20 MBまで · アップロードなし",
    strength: "強度",
    strengthHint: "上げると表面の凹凸がより急に見えます。",
    blur: "細部をぼかす",
    blurHint: "変換前に高さのノイズを滑らかにします。",
    invertX: "Xを反転",
    invertXHint: "赤チャンネルの向きを反転します。",
    invertY: "Yを反転",
    invertYHint: "オフ：DirectX（−Y）。オン：OpenGL（+Y）、Blenderも同様。",
    normal: "ノーマルマップ",
    source: "高さマップ",
    shaded: "ライティングプレビュー",
    empty: "高さマップを選ぶと結果が表示されます。",
    download: "PNGをダウンロード",
    outputLimit: "大きな画像のノーマルマップ表示とPNG出力は約200万画素に縮小されます。",
    usageTitle: "ノーマルマップの使い方",
    inputTitle: "高さマップを用意",
    inputBody:
      "グレースケール画像を使い、白を高く、黒を低くします。明るさを高さとして扱い、実際の形状は復元しません。写真の照明や影は誤った凹凸になり得ます。",
    outputTitle: "得られるもの",
    outputBody:
      "表面の光の当たり方を変えるPNGノーマルマップを出力します。プレビューは単一光源による確認で、完全なマテリアル再現ではありません。メッシュの輪郭は変わらず、形状、ラフネス、カラーは出力されません。",
    blenderTitle: "Blender",
    blenderBody:
      "「Yを反転」をオン、「Xを反転」をオフにします。PNGのImage TextureをNon-Colorにし、Tangent空間のNormal Mapノードを経てPrincipled BSDFのNormal入力につなぎます。",
    blenderLink: "BlenderのNormal Mapドキュメント",
    privacy:
      "処理はすべてこのブラウザ内で行われます。ログイン、アップロード、クレジットは不要です。",
    invalid: "20 MB以下のPNG、JPG、WebP画像を選択してください。",
    error: "この画像を処理できませんでした。より小さい画像をお試しください。",
    exampleLabels: ["風化した石壁", "レンガ", "オーク木目", "レザーのシボ"],
    proofTitle: "ノーマルマップで起きること",
    proofNote:
      "各マップはこのブラウザで写真の輝度から計算しています。強度 0.022、ぼかし 1、OpenGL の Y。ライティングは平面への斜光 1 灯です。",
    photo: "写真",
    lit: "ライティング",
    dragHint: "石壁のプレビューをドラッグするとライトが動きます。",
    materials: [
      { name: "風化した石壁", caption: "石灰岩の穴と亀裂が傾きになります。" },
      { name: "レンガ", caption: "暗い目地はレンガの間のくぼみとして読めます。" },
      { name: "オーク木目", caption: "暗い木目が光の下で溝になります。" },
      { name: "レザーのシボ", caption: "毛穴としわが斜光を受けます。" },
    ],
    stepsTitle: "ノーマルマップの作り方",
    steps: [
      {
        title: "画像を入れる",
        body: "PNG、JPG、WebP はこのブラウザに残ります。アップロードしません。",
      },
      {
        title: "強度・ぼかし・Yを決める",
        body: "Y反転オンが OpenGL（Blender を含む）。オフが DirectX です。",
      },
      {
        title: "PNGを保存",
        body: "接線空間のノーマルマップとして使います。メッシュは動きません。",
      },
    ],
    settingsTitle: "各設定が変えるもの",
    settingsBody:
      "同じレンガ写真で、設定は一つずつ変えています。強度は傾き、ぼかしは変換前の輝度を滑らかにします。X反転は赤、Y反転は緑です。",
    strengthLow: "強度 0.004",
    strengthHigh: "強度 0.048",
    blurOff: "ぼかし 0",
    blurOn: "ぼかし 4",
    conventionTitle: "OpenGL と DirectX",
    conventionBody:
      "緑チャンネルが Y 軸です。DirectX は下向き、OpenGL（Blender を含む）は上向き。グレーの段はそのチャンネルだけです。ライティングの段は同じ頭上光なので、凹凸が反転します。",
    opengl: "OpenGL · Y反転オン",
    directx: "DirectX · Y反転オフ",
    green: "緑チャンネル",
    enginesTitle: "Blender、Unity、Unreal で使う",
    unityTitle: "Unity",
    unityBody:
      "Unity は OpenGL 式の接線ノーマル（赤が右、緑が上）を期待します。Y反転をオンにして書き出し、Texture Type を Normal map にします。DirectX で書き出した場合は、そのテクスチャで Flip Green Channel を有効にします。",
    unrealTitle: "Unreal",
    unrealBody:
      "Unreal は DirectX 式（緑が下）です。Y反転オフで書き出し、圧縮を Normalmap にしてマテリアルの Normal につなぎます。凹凸が逆なら、そのテクスチャで緑チャンネルを反転します。",
    faqTitle: "質問",
    faqs: [
      {
        question: "ノーマルマップとバンプ / ハイトマップの違いは？",
        answer:
          "ハイトマップは高さをグレースケールで持ちます。ノーマルマップは面の向きを RGB で持つので、光が傾きに沿います。このページは明るさから向きを求めます。メッシュは変位せず、輪郭も変わりません。",
      },
      {
        question: "写真から作れますか？",
        answer:
          "はい。明るさを高さとして扱います。均一な照明の写真かグレースケールのハイトマップが安定します。影、ハイライト、印刷された色は誤った凹凸になり得ます。",
      },
      {
        question: "結果は継ぎ目なく繰り返せますか？",
        answer:
          "元画像がすでにタイルする場合だけです。継ぎ目は消しません。シームレステクスチャ生成でタイルを作り、その画像をここで変換してください。",
      },
      {
        question: "画像はアップロードされますか？",
        answer:
          "いいえ。変換、ライティング確認、PNG の保存はすべてこのブラウザ内です。ログインもクレジットも不要です。",
      },
      {
        question: "ノーマルマップは AI モデルの生成ですか？",
        answer:
          "いいえ。各ピクセルは隣の明るさから求め、強度、ぼかし、X/Y 反転を適用します。画像処理であり、新しいテクスチャの生成ではありません。",
      },
    ],
    relatedTitle: "次に使う",
    seamlessTitle: "シームレステクスチャ生成",
    seamlessBody: "繰り返すタイルを作ってから、ここでノーマルマップにします。",
    toolsTitle: "画像ツール",
    toolsBody: "ほかの画像ツール。ブラウザ内の実用ツールも含みます。",
  },
  ko: {
    ...en,
    title: "노멀 맵 생성기",
    seoTitle: "무료 노멀 맵 생성기 | 업로드 없이",
    description:
      "사진이나 하이트 맵을 브라우저에서 OpenGL 또는 DirectX 노멀 맵으로 바꿉니다. 업로드하지 않습니다. 강도를 맞춘 뒤 PNG로 저장하세요.",
    eyebrow: "무료 · 브라우저에서 처리",
    start: "노멀 맵 만들기",
    editorTitle: "높이를 표면 디테일로.",
    editorBody:
      "예측 가능한 결과에는 회색조 높이 맵을 사용하세요. 컬러 사진은 밝기만으로 해석합니다.",
    upload: "높이 맵 선택",
    replace: "이미지 교체",
    examples: "예시 사용해 보기",
    fileHint: "PNG, JPG 또는 WebP · 최대 20 MB · 업로드 없음",
    strength: "강도",
    strengthHint: "높이면 표면 굴곡이 더 가파르게 보입니다.",
    blur: "디테일 흐리기",
    blurHint: "변환 전에 높이 변화의 노이즈를 부드럽게 합니다.",
    invertX: "X 반전",
    invertXHint: "빨간색 채널의 방향을 뒤집습니다.",
    invertY: "Y 반전",
    invertYHint: "끔: DirectX(−Y). 켬: OpenGL(+Y), Blender 포함.",
    normal: "노멀 맵",
    source: "높이 맵",
    shaded: "조명 미리보기",
    empty: "높이 맵을 선택하면 노멀 맵이 표시됩니다.",
    download: "PNG 다운로드",
    outputLimit: "큰 이미지의 노멀 맵 미리보기와 PNG 출력은 약 200만 픽셀로 축소됩니다.",
    usageTitle: "노멀 맵 사용하기",
    inputTitle: "높이 맵 준비",
    inputBody:
      "회색조에서 흰색은 높은 곳, 검은색은 낮은 곳을 뜻합니다. 밝기를 높이로 해석할 뿐 실제 형상을 복원하지 않으므로 사진의 조명과 그림자가 잘못된 요철이 될 수 있습니다.",
    outputTitle: "출력 결과",
    outputBody:
      "표면에 빛이 닿는 방식을 바꾸는 PNG 노멀 맵을 다운로드합니다. 미리보기는 단일 광원 검사이며 전체 재질 시뮬레이션은 아닙니다. 메시 윤곽은 바뀌지 않으며 형상, 거칠기, 색상은 내보내지 않습니다.",
    blenderTitle: "Blender",
    blenderBody:
      "‘Y 반전’을 켜고 ‘X 반전’은 끄세요. PNG Image Texture를 Non-Color로 두고 Tangent 공간의 Normal Map 노드를 거쳐 Principled BSDF의 Normal 입력에 연결하세요.",
    blenderLink: "Blender Normal Map 문서",
    privacy:
      "모든 처리는 이 브라우저에서만 실행됩니다. 로그인, 업로드, 크레딧이 필요하지 않습니다.",
    invalid: "20 MB 이하의 PNG, JPG 또는 WebP 이미지를 선택하세요.",
    error: "이 이미지를 처리할 수 없습니다. 더 작은 이미지를 사용해 보세요.",
    exampleLabels: ["풍화된 석벽", "점토 벽돌", "오크 나뭇결", "가죽 결"],
    proofTitle: "노멀 맵이 만드는 차이",
    proofNote:
      "각 맵은 이 브라우저에서 사진 밝기로 계산했습니다. 강도 0.022, 블러 1, OpenGL Y. 조명 이미지는 평면에 비춘 기울어진 빛 하나입니다.",
    photo: "사진",
    lit: "조명 미리보기",
    dragHint: "석벽 미리보기를 드래그하면 조명이 움직입니다.",
    materials: [
      { name: "풍화된 석벽", caption: "석회암의 구멍과 균열이 경사로 바뀝니다." },
      { name: "점토 벽돌", caption: "더 어두운 줄눈은 벽돌 사이의 홈으로 읽힙니다." },
      { name: "오크 나뭇결", caption: "어두운 나뭇결이 빛 아래에서 골이 됩니다." },
      { name: "가죽 결", caption: "모공과 잔주름이 측면광을 받습니다." },
    ],
    stepsTitle: "노멀 맵 만드는 방법",
    steps: [
      {
        title: "이미지 넣기",
        body: "PNG, JPG, WebP는 이 브라우저에 남습니다. 업로드하지 않습니다.",
      },
      {
        title: "강도, 블러, Y 정하기",
        body: "Y 반전을 켜면 OpenGL(Blender 포함), 끄면 DirectX입니다.",
      },
      { title: "PNG 저장", body: "탄젠트 공간 노멀 맵으로 씁니다. 메시는 움직이지 않습니다." },
    ],
    settingsTitle: "설정이 바꾸는 것",
    settingsBody:
      "같은 벽돌 사진에서 설정을 하나씩만 바꿨습니다. 강도는 경사를 키우고, 블러는 변환 전 밝기를 부드럽게 합니다. X 반전은 빨강, Y 반전은 초록입니다.",
    strengthLow: "강도 0.004",
    strengthHigh: "강도 0.048",
    blurOff: "블러 0",
    blurOn: "블러 4",
    conventionTitle: "OpenGL과 DirectX",
    conventionBody:
      "초록 채널이 Y축입니다. DirectX는 아래, OpenGL(Blender 포함)은 위입니다. 회색 줄은 그 채널만 보여 줍니다. 조명 줄은 같은 머리 위 빛이라 요철이 뒤집힙니다.",
    opengl: "OpenGL · Y 반전 켬",
    directx: "DirectX · Y 반전 끔",
    green: "초록 채널",
    enginesTitle: "Blender, Unity, Unreal에서 쓰기",
    unityTitle: "Unity",
    unityBody:
      "Unity는 OpenGL식 탄젠트 노멀(빨강은 오른쪽, 초록은 위)을 기대합니다. Y 반전을 켜서 내보내고 Texture Type을 Normal map으로 두세요. DirectX로 냈다면 해당 텍스처에서 Flip Green Channel을 켭니다.",
    unrealTitle: "Unreal",
    unrealBody:
      "Unreal은 초록이 아래인 DirectX 노멀을 기대합니다. Y 반전을 끄고 내보낸 뒤 압축을 Normalmap으로 두고 머티리얼 Normal에 연결하세요. 요철이 뒤집히면 그 텍스처에서 초록 채널을 뒤집으세요.",
    faqTitle: "질문",
    faqs: [
      {
        question: "노멀 맵과 범프/하이트 맵은 어떻게 다른가요?",
        answer:
          "하이트 맵은 높이를 회색조로 담습니다. 노멀 맵은 표면 방향을 RGB로 담아 빛이 경사를 따릅니다. 이 페이지는 밝기에서 방향을 구합니다. 메시를 밀어 올리거나 실루엣을 바꾸지 않습니다.",
      },
      {
        question: "사진으로도 되나요?",
        answer:
          "됩니다. 밝기를 높이로 봅니다. 고르게 찍힌 사진이나 회색조 하이트 맵이 안정적입니다. 그림자, 하이라이트, 인쇄된 색은 잘못된 요철이 될 수 있습니다.",
      },
      {
        question: "결과가 심리스 텍스처가 되나요?",
        answer:
          "원본이 이미 타일될 때만 그렇습니다. 이 도구는 이음새를 지우지 않습니다. 심리스 텍스처 생성기에서 타일을 만든 다음 여기서 변환하세요.",
      },
      {
        question: "이미지가 업로드되나요?",
        answer:
          "아니요. 변환, 조명 미리보기, PNG 저장은 모두 이 브라우저에서 실행됩니다. 로그인과 크레딧이 필요 없습니다.",
      },
      {
        question: "노멀 맵을 AI 모델이 만드나요?",
        answer:
          "아니요. 각 픽셀은 이웃 밝기에서 구하고, 강도, 블러, X/Y 반전을 적용합니다. 이미지를 처리하는 도구이며 새 텍스처를 생성하지 않습니다.",
      },
    ],
    relatedTitle: "이어서 사용",
    seamlessTitle: "심리스 텍스처 생성기",
    seamlessBody: "반복되는 타일을 만든 다음 여기서 노멀 맵으로 바꾸세요.",
    toolsTitle: "이미지 도구",
    toolsBody: "나머지 이미지 도구와 브라우저에서 도는 다른 유틸리티입니다.",
  },
};
