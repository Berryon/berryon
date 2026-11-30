import type { MarketingLocale } from "../../lib/i18n";

export type StudioActId = "direction" | "compare" | "lookbook" | "layers" | "motion";

export type StudioActCopy = {
  id: StudioActId;
  step: string;
  label: string;
  stageCaption: string;
  title: string;
  body: string;
};

export type InfiniteCanvasFinaleCopy = {
  title: string;
  boardTitle: string;
  boardMeta: string;
  dragHint: string;
  resetLabel: string;
  clusters: {
    input: string;
    compare: string;
    lookbook: string;
    layers: string;
    tvc: string;
  };
  nodes: {
    proto: { title: string; tag: string };
    ref: { title: string; tag: string };
    stillA: { title: string; tag: string };
    stillB: { title: string; tag: string };
    stillC: { title: string; tag: string };
    look1: { title: string; tag: string };
    look2: { title: string; tag: string };
    look3: { title: string; tag: string };
    sceneFull: { title: string; tag: string };
    layerDesk: { title: string; tag: string };
    layerMono: { title: string; tag: string };
    layerHifi: { title: string; tag: string };
    layerCoffee: { title: string; tag: string };
    layerBook: { title: string; tag: string };
    tvcFinal: { title: string; tag: string };
  };
  dockNote: string;
};

export type HomeStudioStoryLocaleCopy = {
  eyebrow: string;
  sectionLabel: string;
  projectName: string;
  openInCanvas: string;
  stepNavLabel: string;
  rawFileTag: string;
  refCardTitle: string;
  refCardSwatches: readonly [string, string];
  refCardPalette: string;
  agentInstruction: string;
  comparePicks: readonly [
    { model: string; direction: string },
    { model: string; direction: string; badge: string },
    { model: string; direction: string },
  ];
  lookbookCards: readonly [
    { label: string; tag: string; alt: string },
    { label: string; tag: string; alt: string },
    { label: string; tag: string; alt: string },
  ];
  layerPanelTitle: string;
  layerTags: readonly [string, string, string, string, string];
  layerLegend: readonly [string, string, string, string, string];
  motionBadge: string;
  soundOn: string;
  soundOff: string;
  acts: readonly [StudioActCopy, StudioActCopy, StudioActCopy, StudioActCopy, StudioActCopy];
  canvasFinale: InfiniteCanvasFinaleCopy;
  bentoEyebrow: string;
  bentoTitle: string;
  bentoSubtitle: string;
  faqEyebrow: string;
};

/**
 * Cohesive real asset chain for the 5-act MONO flagship headphone launch workflow.
 * Published to R2 CDN via `public-media-assets.json` and resolved through CdnImage / marketingAssetUrl.
 */
export const homeStudioStoryMedia = {
  prototype: "/studio-demo/mono-01-prototype.webp",
  refLight: "/studio-demo/mono-01-ref-light.webp",
  refMaterial: "/studio-demo/mono-01-ref-material.webp",
  compareBright: "/studio-demo/mono-02a-bright.webp",
  compareDark: "/studio-demo/mono-02b-dark.webp",
  compareConcrete: "/studio-demo/mono-02c-concrete.webp",
  lookProfile: "/studio-demo/mono-03a-profile.webp",
  lookNeck: "/studio-demo/mono-03b-neck.webp",
  lookFront: "/studio-demo/mono-03c-front.webp",
  layerScene: "/studio-demo/mono-04-scene.webp",
  layerDeskBg: "/studio-demo/mono-04-desk-bg.webp",
  layerPlayer: "/studio-demo/mono-04-inst-1.png",
  layerMono: "/studio-demo/mono-04-inst-2.png",
  layerNotebook: "/studio-demo/mono-04-inst-3.png",
  layerEspresso: "/studio-demo/mono-04-inst-4.png",
  launchTvc: "/studio-demo/mono-05-launch-tvc.mp4",
} as const;

export const homeStudioStoryCopy: Record<MarketingLocale, HomeStudioStoryLocaleCopy> = {
  en: {
    eyebrow: "PRODUCT LAUNCH · MONO",
    sectionLabel: "Five-step MONO launch workflow",
    projectName: "MONO · Launch Canvas",
    openInCanvas: "Open in canvas",
    stepNavLabel: "Jump to workflow stage",
    rawFileTag: "R&D_HANDOFF_MONO.PNG",
    refCardTitle: "REFERENCE CARD",
    refCardSwatches: ["Cool backlit lighting", "Brushed aluminum and clear acrylic"],
    refCardPalette: "SILVER / CLEAR / BLACK",
    agentInstruction:
      "@MONO + @Reference — Match brushed silver aluminum and clear acrylic in cool studio light.",
    comparePicks: [
      { model: "GPT Image 2", direction: "Cool white backlight" },
      {
        model: "Nano Banana 2",
        direction: "Dark studio · Rim light",
        badge: "Selected",
      },
      { model: "Flux 2 Pro", direction: "Concrete · Dial close-up" },
    ],
    lookbookCards: [
      {
        label: "LOOK 01 · PROFILE",
        tag: "HERO",
        alt: "Side profile of a model wearing MONO silver and clear headphones",
      },
      {
        label: "LOOK 02 · NECK",
        tag: "3:4",
        alt: "Close-up of MONO headphones resting around a model's neck",
      },
      {
        label: "LOOK 03 · FRONT",
        tag: "3:4",
        alt: "Front portrait of a model wearing MONO headphones",
      },
    ],
    layerPanelTitle: "SPLIT LAYERS · 5 FILES",
    layerTags: [
      "01 · Clean desk background",
      "02 · Notebook (PNG)",
      "03 · Espresso glass (PNG)",
      "04 · Hi-Fi player (PNG)",
      "05 · MONO headphones (PNG)",
    ],
    layerLegend: [
      "05 · MONO Headphones (PNG)",
      "04 · Hi-Fi Player (PNG)",
      "03 · Iced Espresso (PNG)",
      "02 · Linen Notebook (PNG)",
      "01 · Clean Desk Background",
    ],
    motionBadge: "SEEDANCE 2.0 · 15S LAUNCH FILM",
    soundOn: "Sound on",
    soundOff: "Mute",
    acts: [
      {
        id: "direction",
        step: "01",
        label: "Direction",
        stageCaption: "01 · Prototype + Reference Card",
        title: "Lock light and materials from one prototype photo.",
        body: "Place a plain white-background prototype shot on the canvas and attach a Reference Card. Your lighting, brushed silver aluminum, and clear acrylic stay consistent before the first render.",
      },
      {
        id: "compare",
        step: "02",
        label: "Compare",
        stageCaption: "02 · Three-Model Comparison",
        title: "Send one brief to three models and pick the best.",
        body: "Send the same brief to GPT Image 2, Nano Banana 2, and Flux 2 Pro at once. Compare backlit white, dark rim light, and concrete close-ups side by side, then select one.",
      },
      {
        id: "lookbook",
        step: "03",
        label: "Lookbook",
        stageCaption: "03 · On-Model Lookbook",
        title: "Put the same headphone on three people, unchanged.",
        body: "Extend the approved product shot into a matching gray-toned lookbook. Generate a 90° profile, a neck close-up, and a front portrait while keeping every hinge, grille, and dial intact.",
      },
      {
        id: "layers",
        step: "04",
        label: "Layers",
        stageCaption: "04 · One Photo Split into 5 Layers",
        title: "Split one multi-object photo into five editable layers.",
        body: "Break a flat desk scene into a clean background plus four transparent PNGs: headphones, Hi-Fi player, iced espresso, and notebook. Move, resize, or export any layer directly.",
      },
      {
        id: "motion",
        step: "05",
        label: "Launch film",
        stageCaption: "05 · 15-Second Launch Film (Seedance 2.0)",
        title: "Turn approved stills into a 15-second launch film with sound.",
        body: "Send the selected dark still, concrete close-up, neck detail, and 90° profile straight to Seedance 2.0. It cuts them into a 15-second launch film with matching audio.",
      },
    ],
    canvasFinale: {
      title: "Every draft, layer, and final cut stays live on one canvas.",
      boardTitle: "MONO · Infinite Canvas",
      boardMeta: "15 asset nodes · drafts and finals side by side",
      dragHint: "Drag any card to rearrange",
      resetLabel: "Reset layout",
      clusters: {
        input: "01 · PROTOTYPE & REFERENCE",
        compare: "02 · THREE-MODEL COMPARE",
        lookbook: "03 · ON-MODEL LOOKBOOK",
        layers: "04 · SOURCE & 5 SPLIT LAYERS",
        tvc: "05 · 15S LAUNCH FILM",
      },
      nodes: {
        proto: { title: "Prototype", tag: "INPUT" },
        ref: { title: "Ref Card", tag: "REF" },
        stillA: { title: "White Backlit", tag: "Draft" },
        stillB: { title: "Dark Rim Light", tag: "Selected" },
        stillC: { title: "Concrete Macro", tag: "In film" },
        look1: { title: "90° Profile", tag: "LOOK 01" },
        look2: { title: "Neck Close-Up", tag: "LOOK 02" },
        look3: { title: "Front Portrait", tag: "LOOK 03" },
        sceneFull: { title: "Multi-Object Photo", tag: "16:9" },
        layerDesk: { title: "01 Clean Desk", tag: "BG" },
        layerMono: { title: "05 MONO", tag: "PNG" },
        layerHifi: { title: "04 Hi-Fi Player", tag: "PNG" },
        layerCoffee: { title: "03 Espresso", tag: "PNG" },
        layerBook: { title: "02 Notebook", tag: "PNG" },
        tvcFinal: { title: "MONO · 15s Launch Film", tag: "SEEDANCE 2.0 · 16:9" },
      },
      dockNote: "Freeform canvas · Every asset stays live",
    },
    bentoEyebrow: "BEYOND MONO",
    bentoTitle: "The same canvas works on any product.",
    bentoSubtitle:
      "Take the MONO workflow to any category: remix scenes, upscale 4×, cut out subjects, expand frames, and compare models.",
    faqEyebrow: "QUESTIONS",
  },
  "zh-CN": {
    eyebrow: "MONO · 新品发布流程",
    sectionLabel: "MONO 五步发布流程",
    projectName: "MONO · 新品发布画布",
    openInCanvas: "打开画布",
    stepNavLabel: "跳转到对应步骤",
    rawFileTag: "R&D_HANDOFF_MONO.PNG",
    refCardTitle: "参考卡",
    refCardSwatches: ["冷白逆光布光参考", "喷砂银铝与透明亚克力"],
    refCardPalette: "银 / 透明 / 黑",
    agentInstruction: "@MONO + @参考卡 — 固定喷砂银铝与透明腔体材质，保持冷色棚拍光影。",
    comparePicks: [
      { model: "GPT Image 2", direction: "冷白逆光 · 通透质感" },
      { model: "Nano Banana 2", direction: "深色背景 · 金属轮廓光", badge: "已选定" },
      { model: "Flux 2 Pro", direction: "水泥台面 · 滚轮微距" },
    ],
    lookbookCards: [
      {
        label: "LOOK 01 · 90° 侧脸",
        tag: "主图",
        alt: "模特佩戴 MONO 银铝透明头戴耳机的 90 度侧脸肖像",
      },
      {
        label: "LOOK 02 · 颈挂特写",
        tag: "3:4",
        alt: "MONO 耳机挂在模特颈间的近景特写",
      },
      {
        label: "LOOK 03 · 正面肖像",
        tag: "3:4",
        alt: "模特佩戴 MONO 耳机的正面棚拍肖像",
      },
    ],
    layerPanelTitle: "拆分图层 · 5 个文件",
    layerTags: [
      "01 · 纯净桌面背景",
      "02 · 笔记本 (PNG)",
      "03 · 冰美式玻璃杯 (PNG)",
      "04 · Hi-Fi 播放器 (PNG)",
      "05 · MONO 耳机 (PNG)",
    ],
    layerLegend: [
      "05 · MONO 耳机 (透明 PNG)",
      "04 · Hi-Fi 播放器 (透明 PNG)",
      "03 · 冰美式玻璃杯 (透明 PNG)",
      "02 · 亚麻笔记本 (透明 PNG)",
      "01 · 纯净混凝土桌面背景",
    ],
    motionBadge: "SEEDANCE 2.0 · 15 秒发布短片",
    soundOn: "开启声音",
    soundOff: "静音",
    acts: [
      {
        id: "direction",
        step: "01",
        label: "定调",
        stageCaption: "01 · 白底样机 + 参考卡",
        title: "从一张白底样机出发，先锁定光影和材质。",
        body: "把白底工程样机拖进画布，配上一张参考卡。在生成第一张图前，就把冷白逆光、喷砂银铝和透明亚克力固定下来。",
      },
      {
        id: "compare",
        step: "02",
        label: "比稿",
        stageCaption: "02 · 三模型同屏比稿",
        title: "一份需求发给三个模型，同屏挑出最佳方案。",
        body: "同一份需求同时发给 GPT Image 2、Nano Banana 2 和 Flux 2 Pro。冷白逆光、深色轮廓光与水泥微距并排对比，选定一版。",
      },
      {
        id: "lookbook",
        step: "03",
        label: "Lookbook",
        stageCaption: "03 · 真人佩戴 Lookbook",
        title: "同一副耳机戴到三位模特身上，外观不变形。",
        body: "从定稿产品图延展出统一灰调的真人佩戴图。90° 侧脸、颈挂特写与正面肖像都在同一画布生成，金属结构与旋钮细节保持一致。",
      },
      {
        id: "layers",
        step: "04",
        label: "拆图层",
        stageCaption: "04 · 一张多物体图拆成 5 个图层",
        title: "一张多物体照片，拆成空桌面和 4 个透明图层。",
        body: "把整张桌面图自动拆成一个干净的水泥桌面底图，以及耳机、Hi-Fi 播放器、冰美式和笔记本 4 个透明 PNG，每个物体都能单独移动或导出。",
      },
      {
        id: "motion",
        step: "05",
        label: "发布短片",
        stageCaption: "05 · 15 秒发布短片（Seedance 2.0）",
        title: "用过稿静图直出 15 秒发布短片，自带音效。",
        body: "把选定的深色主图、水泥微距、颈挂特写和 90° 侧脸交给 Seedance 2.0，直接生成带同步音效的 15 秒多镜头发布短片。",
      },
    ],
    canvasFinale: {
      title: "所有草稿、分层和最终成片，都留在同一张画布上。",
      boardTitle: "MONO · 无限画布",
      boardMeta: "15 个资产节点 · 草稿与定稿并存",
      dragHint: "拖拽卡片自由排布",
      resetLabel: "重置排布",
      clusters: {
        input: "01 · 样机与参考卡",
        compare: "02 · 三模型比稿",
        lookbook: "03 · 真人 LOOKBOOK",
        layers: "04 · 原图与 5 个拆分图层",
        tvc: "05 · 15 秒发布短片",
      },
      nodes: {
        proto: { title: "工程样机", tag: "输入" },
        ref: { title: "参考卡", tag: "参考" },
        stillA: { title: "冷白逆光", tag: "草稿" },
        stillB: { title: "深色轮廓光", tag: "已选定" },
        stillC: { title: "水泥微距", tag: "短片素材" },
        look1: { title: "90° 侧脸", tag: "LOOK 01" },
        look2: { title: "颈挂特写", tag: "LOOK 02" },
        look3: { title: "正面肖像", tag: "LOOK 03" },
        sceneFull: { title: "多物体原图", tag: "16:9" },
        layerDesk: { title: "01 空桌面", tag: "底图" },
        layerMono: { title: "05 MONO 耳机", tag: "PNG" },
        layerHifi: { title: "04 播放器", tag: "PNG" },
        layerCoffee: { title: "03 冰美式", tag: "PNG" },
        layerBook: { title: "02 笔记本", tag: "PNG" },
        tvcFinal: { title: "MONO · 15 秒发布短片", tag: "SEEDANCE 2.0 · 16:9" },
      },
      dockNote: "自由排布 · 全部留在画布",
    },
    bentoEyebrow: "不止 MONO",
    bentoTitle: "同一张画布，适用任何产品。",
    bentoSubtitle: "把 MONO 这套流程用到任何品类：换场景、4× 超分、去背景、扩图与模型对比。",
    faqEyebrow: "常见问题",
  },
  ja: {
    eyebrow: "MONO · 製品ローンチ手順",
    sectionLabel: "MONO 5ステップのローンチ制作",
    projectName: "MONO · ローンチキャンバス",
    openInCanvas: "キャンバスを開く",
    stepNavLabel: "ステップへ移動",
    rawFileTag: "R&D_HANDOFF_MONO.PNG",
    refCardTitle: "リファレンスカード",
    refCardSwatches: ["寒色バックライトの照明", "ヘアライン銀アルミと透明アクリル"],
    refCardPalette: "シルバー / 透明 / ブラック",
    agentInstruction:
      "@MONO + @リファレンス — 銀アルミと透明チャンバーの質感を保ち、寒色ライトで撮影。",
    comparePicks: [
      { model: "GPT Image 2", direction: "寒色ホワイト逆光" },
      { model: "Nano Banana 2", direction: "暗背景 · 輪郭リム光", badge: "採用" },
      { model: "Flux 2 Pro", direction: "コンクリート · ダイヤル接写" },
    ],
    lookbookCards: [
      {
        label: "LOOK 01 · 横顔",
        tag: "HERO",
        alt: "MONOヘッドホンを装着した90度横顔のポートレート",
      },
      {
        label: "LOOK 02 · 首掛け",
        tag: "3:4",
        alt: "首に掛けたMONOヘッドホンのクローズアップ",
      },
      {
        label: "LOOK 03 · 正面",
        tag: "3:4",
        alt: "MONOヘッドホンを装着した正面ポートレート",
      },
    ],
    layerPanelTitle: "分解レイヤー · 5ファイル",
    layerTags: [
      "01 · デスク背景",
      "02 · ノート (PNG)",
      "03 · アイスコーヒー (PNG)",
      "04 · Hi-Fiプレイヤー (PNG)",
      "05 · MONOヘッドホン (PNG)",
    ],
    layerLegend: [
      "05 · MONO ヘッドホン (透過PNG)",
      "04 · Hi-Fi プレイヤー (透過PNG)",
      "03 · アイスコーヒー (透過PNG)",
      "02 · リネンノート (透過PNG)",
      "01 · 無人コンクリートデスク背景",
    ],
    motionBadge: "SEEDANCE 2.0 · 15秒ローンチ映像",
    soundOn: "音声オン",
    soundOff: "ミュート",
    acts: [
      {
        id: "direction",
        step: "01",
        label: "方向設定",
        stageCaption: "01 · 試作写真 + リファレンスカード",
        title: "試作写真1枚から、光と素材感を最初に固定。",
        body: "白背景の試作写真を置き、リファレンスカードを添えます。生成前に寒色の逆光、銀アルミ、透明アクリルの質感を揃えます。",
      },
      {
        id: "compare",
        step: "02",
        label: "モデル比較",
        stageCaption: "02 · 3モデル同時比較",
        title: "1つの指示を3モデルに送り、1案を選ぶ。",
        body: "同じ指示をGPT Image 2、Nano Banana 2、Flux 2 Proへ同時送信。白逆光、暗背景リム光、コンクリート接写を並べて選びます。",
      },
      {
        id: "lookbook",
        step: "03",
        label: "ルックブック",
        stageCaption: "03 · 着用ルックブック",
        title: "同じヘッドホンを3人に着用、形状は変えない。",
        body: "採用した製品写真からグレー基調の着用カットへ展開。90°横顔、首掛け接写、正面の3カットでも部品や造形はそのまま保ちます。",
      },
      {
        id: "layers",
        step: "04",
        label: "レイヤー分解",
        stageCaption: "04 · 1枚の写真を5レイヤーへ分解",
        title: "多物体の1枚を、背景と4つの透過PNGに分解。",
        body: "机上の写真を無人のデスク背景と4つの透過PNG（ヘッドホン、プレイヤー、コーヒー、ノート）に分離。各パーツを自由に動かして書き出せます。",
      },
      {
        id: "motion",
        step: "05",
        label: "ローンチ映像",
        stageCaption: "05 · 15秒ローンチ映像（Seedance 2.0）",
        title: "採用静止画を、音声付きの15秒ローンチ映像へ。",
        body: "選んだ暗背景カット、接写、首掛け、90°横顔をSeedance 2.0へ渡し、音声付きの15秒ローンチ映像にまとめます。",
      },
    ],
    canvasFinale: {
      title: "下書き、分解レイヤー、完成映像まで1枚のキャンバスに残ります。",
      boardTitle: "MONO · 無限キャンバス",
      boardMeta: "15アセット · 下書きと採用稿が共存",
      dragHint: "カードをドラッグして自由に配置",
      resetLabel: "配置をリセット",
      clusters: {
        input: "01 · 試作機とリファレンス",
        compare: "02 · 3モデル比較",
        lookbook: "03 · 着用ルックブック",
        layers: "04 · 元画像と5レイヤー",
        tvc: "05 · 15秒ローンチ映像",
      },
      nodes: {
        proto: { title: "試作機", tag: "INPUT" },
        ref: { title: "参照カード", tag: "REF" },
        stillA: { title: "白バックライト", tag: "下書き" },
        stillB: { title: "暗背景リム光", tag: "採用" },
        stillC: { title: "コンクリート", tag: "映像素材" },
        look1: { title: "90° 横顔", tag: "LOOK 01" },
        look2: { title: "首掛け接写", tag: "LOOK 02" },
        look3: { title: "正面カット", tag: "LOOK 03" },
        sceneFull: { title: "多物体写真", tag: "16:9" },
        layerDesk: { title: "01 無人デスク", tag: "BG" },
        layerMono: { title: "05 MONO", tag: "PNG" },
        layerHifi: { title: "04 プレイヤー", tag: "PNG" },
        layerCoffee: { title: "03 コーヒー", tag: "PNG" },
        layerBook: { title: "02 ノート", tag: "PNG" },
        tvcFinal: { title: "MONO · 15秒ローンチ映像", tag: "SEEDANCE 2.0 · 16:9" },
      },
      dockNote: "自由な配置 · すべての素材が1枚に",
    },
    bentoEyebrow: "MONO 以外の製品にも",
    bentoTitle: "どの製品も、同じキャンバスで。",
    bentoSubtitle:
      "MONO で使った手順そのままに、シーン変更、4倍拡大、背景削除、拡張、モデル比較まで完結します。",
    faqEyebrow: "よくある質問",
  },
  ko: {
    eyebrow: "MONO · 제품 론칭 워크플로우",
    sectionLabel: "MONO 5단계 론칭 워크플로우",
    projectName: "MONO · 론칭 캔버스",
    openInCanvas: "캔버스 열기",
    stepNavLabel: "단계로 이동",
    rawFileTag: "R&D_HANDOFF_MONO.PNG",
    refCardTitle: "레퍼런스 카드",
    refCardSwatches: ["차가운 백라이트 조명", "브러시드 실버 알루미늄·투명 아크릴"],
    refCardPalette: "실버 / 투명 / 블랙",
    agentInstruction:
      "@MONO + @레퍼런스 — 실버 알루미늄과 투명 챔버 질감을 유지해 차가운 조명으로 촬영.",
    comparePicks: [
      { model: "GPT Image 2", direction: "차가운 화이트 백라이트" },
      { model: "Nano Banana 2", direction: "어두운 배경 · 림 라이트", badge: "선택됨" },
      { model: "Flux 2 Pro", direction: "콘크리트 · 다이얼 클로즈업" },
    ],
    lookbookCards: [
      {
        label: "LOOK 01 · 측면",
        tag: "HERO",
        alt: "MONO 헤드폰을 착용한 모델의 90도 측면 사진",
      },
      {
        label: "LOOK 02 · 목걸이",
        tag: "3:4",
        alt: "목에 건 MONO 헤드폰 클로즈업 사진",
      },
      {
        label: "LOOK 03 · 정면",
        tag: "3:4",
        alt: "MONO 헤드폰을 착용한 모델의 정면 사진",
      },
    ],
    layerPanelTitle: "분리 레이어 · 5개 파일",
    layerTags: [
      "01 · 빈 데스크 배경",
      "02 · 노트 (PNG)",
      "03 · 아이스 커피 (PNG)",
      "04 · Hi-Fi 플레이어 (PNG)",
      "05 · MONO 헤드폰 (PNG)",
    ],
    layerLegend: [
      "05 · MONO 헤드폰 (투명 PNG)",
      "04 · Hi-Fi 플레이어 (투명 PNG)",
      "03 · 아이스 에스프레소 (투명 PNG)",
      "02 · 린넨 노트 (투명 PNG)",
      "01 · 깨끗한 콘크리트 데스크 배경",
    ],
    motionBadge: "SEEDANCE 2.0 · 15초 론칭 영상",
    soundOn: "사운드 켜기",
    soundOff: "음소거",
    acts: [
      {
        id: "direction",
        step: "01",
        label: "톤 고정",
        stageCaption: "01 · 시제품 사진 + 레퍼런스 카드",
        title: "시제품 사진 한 장으로 빛과 질감을 고정.",
        body: "흰 배경 시제품 사진에 레퍼런스 카드를 붙입니다. 첫 생성 전에 차가운 역광, 실버 알루미늄, 투명 아크릴 톤을 고정합니다.",
      },
      {
        id: "compare",
        step: "02",
        label: "모델 비교",
        stageCaption: "02 · 3개 모델 동시 비교",
        title: "브리프 하나로 세 모델을 비교해 선택.",
        body: "GPT Image 2, Nano Banana 2, Flux 2 Pro에 같은 브리프를 보내고, 나란히 비교해 하나를 고릅니다.",
      },
      {
        id: "lookbook",
        step: "03",
        label: "룩북",
        stageCaption: "03 · 착용 룩북",
        title: "같은 헤드폰을 세 명에게 변형 없이 착용.",
        body: "확정된 제품 컷에서 통일된 그레이 톤 룩북을 만듭니다. 90° 측면, 목 클로즈업, 정면 컷에서도 모든 부품과 형태가 그대로 유지됩니다.",
      },
      {
        id: "layers",
        step: "04",
        label: "레이어 분리",
        stageCaption: "04 · 한 장의 사진을 5개 레이어로 분리",
        title: "한 장을 배경과 투명 PNG 4개로 분리.",
        body: "데스크 사진 한 장을 빈 배경과 헤드폰·플레이어·커피·노트 투명 PNG 4장으로 나눕니다. 각 레이어를 바로 옮기고 내보냅니다.",
      },
      {
        id: "motion",
        step: "05",
        label: "론칭 영상",
        stageCaption: "05 · 15초 론칭 영상 (Seedance 2.0)",
        title: "확정 스틸로 사운드 포함 15초 론칭 영상.",
        body: "선택한 스틸, 콘크리트 접사, 목 디테일, 90° 측면을 Seedance 2.0에 보내 사운드 포함 15초 론칭 영상을 만듭니다.",
      },
    ],
    canvasFinale: {
      title: "모든 초안, 분리 레이어, 최종 영상이 하나의 캔버스에 남습니다.",
      boardTitle: "MONO · 무한 캔버스",
      boardMeta: "15개 에셋 노드 · 초안과 최종본 공존",
      dragHint: "카드를 드래그해 자유롭게 배치",
      resetLabel: "배치 초기화",
      clusters: {
        input: "01 · 시제품 & 레퍼런스",
        compare: "02 · 3모델 비교",
        lookbook: "03 · 착용 룩북",
        layers: "04 · 원본 & 5개 레이어",
        tvc: "05 · 15초 론칭 영상",
      },
      nodes: {
        proto: { title: "시제품 원본", tag: "INPUT" },
        ref: { title: "레퍼런스 카드", tag: "REF" },
        stillA: { title: "화이트 백라이트", tag: "초안" },
        stillB: { title: "어두운 림 라이트", tag: "선택됨" },
        stillC: { title: "콘크리트 접사", tag: "영상 사용" },
        look1: { title: "90° 측면", tag: "LOOK 01" },
        look2: { title: "목 디테일", tag: "LOOK 02" },
        look3: { title: "정면 컷", tag: "LOOK 03" },
        sceneFull: { title: "다중 오브젝트 원본", tag: "16:9" },
        layerDesk: { title: "01 빈 데스크", tag: "BG" },
        layerMono: { title: "05 MONO", tag: "PNG" },
        layerHifi: { title: "04 플레이어", tag: "PNG" },
        layerCoffee: { title: "03 에스프레소", tag: "PNG" },
        layerBook: { title: "02 노트", tag: "PNG" },
        tvcFinal: { title: "MONO · 15초 론칭 영상", tag: "SEEDANCE 2.0 · 16:9" },
      },
      dockNote: "자유로운 배치 · 모든 에셋이 한 캔버스에",
    },
    bentoEyebrow: "MONO를 넘어",
    bentoTitle: "어떤 제품도 같은 캔버스로.",
    bentoSubtitle: "MONO의 도구로 장면 변경, 4배 확대, 배경 제거, 확장, 모델 비교를 끝냅니다.",
    faqEyebrow: "자주 묻는 질문",
  },
};
