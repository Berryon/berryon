import { MARKETING_BILLING } from "../../lib/format-usd";
import type { MarketingLocale } from "../../lib/i18n";

export type ShowcaseRowId = "direction" | "compare" | "lookbook" | "remix" | "layers" | "refine";

export type RefineToolTabId = "remove-background" | "expand-canvas" | "upscale";

export type HeroBeatCopy = {
  id: string;
  step: string;
  label: string;
  caption: string;
  cursorTag: string;
  statusPill: string;
  agentMention: string;
  agentPrompt: string;
  agentSteps: readonly [string, string, string];
  agentReply: string;
};

export type ShowcaseRowCopy = {
  id: ShowcaseRowId;
  eyebrow: string;
  title: string;
  body: string;
  cta: string;
  href: string;
  stageTitle: string;
  stageBadge: string;
};

export type RefineTabCopy = {
  id: RefineToolTabId;
  label: string;
  beforeLabel: string;
  afterLabel: string;
  readout: string;
  href: string;
  cta: string;
};

export type HomeCanvasShowcaseLocaleCopy = {
  heroStage: {
    boardName: string;
    liveLabel: string;
    zoomLabel: string;
    composerPlaceholder: string;
    beats: readonly [HeroBeatCopy, HeroBeatCopy, HeroBeatCopy, HeroBeatCopy];
  };
  modelsEyebrow: string;
  sectionEyebrow: string;
  sectionTitle: string;
  sectionSubtitle: string;
  rows: readonly [
    ShowcaseRowCopy,
    ShowcaseRowCopy,
    ShowcaseRowCopy,
    ShowcaseRowCopy,
    ShowcaseRowCopy,
    ShowcaseRowCopy,
  ];
  stageUi: {
    referenceConnected: string;
    referenceLockPill: string;
    promptDispatchLabel: string;
    comparePrompt: string;
    compareClickHint: string;
    agentHeader: string;
    agentMention: string;
    agentUserPrompt: string;
    agentSteps: readonly [string, string, string];
    agentReply: string;
    remixToolbar: readonly [string, string, string, string, string];
    remixPinNote: string;
    remixBefore: string;
    remixAfter: string;
    remixToggleHint: string;
    layersFlatLabel: string;
    layersSplitLabel: string;
    layersPanelTitle: string;
    layersExportHint: string;
    layersNames: readonly [string, string, string, string, string, string];
    refineTabs: readonly [RefineTabCopy, RefineTabCopy, RefineTabCopy];
  };
  finaleHeader: {
    eyebrow: string;
    title: string;
    body: string;
    deliverablesCluster: string;
    deliverablesTitle: string;
    deliverablesTag: string;
    deliverablesRatioTag: string;
  };
  closingCta: {
    eyebrow: string;
    title: string;
    subtitle: string;
    primaryCta: string;
    secondaryCta: string;
  };
};

export const homeCanvasShowcaseCopy: Record<MarketingLocale, HomeCanvasShowcaseLocaleCopy> = {
  en: {
    heroStage: {
      boardName: "MONO · Visual Design Canvas",
      liveLabel: "Canvas Live",
      zoomLabel: "100%",
      composerPlaceholder:
        "@MONO + @Reference: Compare 3 models, build on-model lookbook, split PNG layers",
      beats: [
        {
          id: "compare",
          step: "01",
          label: "Compare models",
          caption: "Send one brief to 3 image models side by side",
          cursorTag: "Picking hero",
          statusPill: "3 renders ready",
          agentMention: "@MONO_Prototype",
          agentPrompt:
            "Compare three studio lighting directions across GPT Image 2, Nano Banana 2, and Flux 2 Pro.",
          agentSteps: [
            "Read prototype & reference swatches",
            "Dispatched 3 models in parallel",
            "Selected dark rim-light hero",
          ],
          agentReply:
            "All three renders are on the canvas. Nano Banana 2 keeps the brushed aluminum edge cleanest.",
        },
        {
          id: "lookbook",
          step: "02",
          label: "Agent lookbook",
          caption: "Place the same product on 3 models with @mentions",
          cursorTag: "Building series",
          statusPill: "3 angles matched",
          agentMention: "@MONO_Dark_Hero",
          agentPrompt:
            "Put this headphone on three models: 90° profile, neck close-up, and front portrait.",
          agentSteps: [
            "Locked earcup hinge & dial geometry",
            "Matched cool gray editorial light",
            "Placed 3 lookbook cards on canvas",
          ],
          agentReply:
            "Placed all three lookbook angles beside the hero still with consistent product details.",
        },
        {
          id: "layers",
          step: "03",
          label: "Split layers",
          caption: "Isolate bottles, jar, sunglasses, marble & curtain",
          cursorTag: "Decomposing",
          statusPill: "6 alpha layers",
          agentMention: "@Skincare_Still",
          agentPrompt:
            "Split this skincare photo into editable transparent layers so I can rearrange each bottle.",
          agentSteps: [
            "Separated red velvet & marble surfaces",
            "Isolated 3 skincare containers + shades",
            "Built 6 transparent layers on board",
          ],
          agentReply:
            "Split into 6 clean layers. Select any bottle, jar, or surface to move or export it individually.",
        },
        {
          id: "remix",
          step: "04",
          label: "Remix & refine",
          caption: "Change lighting and scene directly from the toolbar",
          cursorTag: "Remixing scene",
          statusPill: "Subject locked",
          agentMention: "@Running_Shoe",
          agentPrompt:
            "Shift the sunlit track into a wet blue-hour city street while keeping the shoe and stride fixed.",
          agentSteps: [
            "Locked sneaker geometry & stride",
            "Applied pin #1 blue-hour remix",
            "Synced before/after on canvas",
          ],
          agentReply:
            "Remixed the backdrop into blue-hour rain while keeping every lace and sole highlight intact.",
        },
      ],
    },
    modelsEyebrow: "Frontier image models, ready side by side on one canvas",
    sectionEyebrow: "Inside the canvas",
    sectionTitle: "Six image workflows, all on one board.",
    sectionSubtitle:
      "Lock visual direction, compare models side by side, build series with a canvas-aware Agent, remix directly on the image, decompose into PNG layers, and finish for delivery.",
    rows: [
      {
        id: "direction",
        eyebrow: "Reference Cards",
        title: "Lock light and materials before the first render",
        body: "Drop a plain prototype photo onto the canvas and wire it to a Reference Card. Brushed silver aluminum, clear acrylic, and cool studio rim light stay fixed across every generation.",
        cta: "Explore canvas workflows",
        href: "/guides/canvas",
        stageTitle: "Reference Card · Material & Light",
        stageBadge: "Style locked",
      },
      {
        id: "compare",
        eyebrow: "Multi-Model Compare",
        title: "One brief, three models, side by side",
        body: "Send the same brief to GPT Image 2, Nano Banana 2, and Flux 2 Pro at once. Inspect lighting, surface texture, and framing together, pick the winner, and keep drafts nearby.",
        cta: "Compare GPT Image 2 vs Nano Banana 2",
        href: "/gpt-image-2-vs-nano-banana-2",
        stageTitle: "Parallel Dispatch · 3 Models",
        stageBadge: "Click any render",
      },
      {
        id: "lookbook",
        eyebrow: "Canvas Design Agent",
        title: "Direct an Agent that reads the cards you mention",
        body: "Mention any image card with @ inside chat. The Agent reads your selection, plans the shoot, and places consistent on-model lookbook shots right onto the canvas.",
        cta: "Open canvas with Agent",
        href: "/app",
        stageTitle: "Design Agent · @Selection Aware",
        stageBadge: "3 shots placed",
      },
      {
        id: "remix",
        eyebrow: "Direct Canvas Edits",
        title: "Remix scenes or pin an edit directly on the image",
        body: "Click any card to open the floating toolbar. Drop an annotation pin or hit Remix to move a sunlit running shoe into a blue-hour rain street while keeping the product and stride intact.",
        cta: "See how canvas Remix works",
        href: "/guides/canvas",
        stageTitle: "Floating Toolbar · Pin & Remix",
        stageBadge: "Click to compare",
      },
      {
        id: "layers",
        eyebrow: "Layer Decomposition",
        title: "Split one flat photo into editable transparent layers",
        body: "Click Decompose on a skincare campaign shot to isolate the velvet curtain, marble tabletop, sunglasses, both serum bottles, and the cream jar as independent layers. Move, hide, or export any piece directly.",
        cta: "Try Image Layer Separator",
        href: "/image-layer-separator",
        stageTitle: "Decompose · 6 Transparent Layers",
        stageBadge: "Hover or toggle layers",
      },
      {
        id: "refine",
        eyebrow: "Finishing Toolbar",
        title: "Cut out, expand frames, and restore 4× detail",
        body: "Finish production visuals without leaving the canvas: lift clean transparent cutouts, extend a 1:1 shot into 3:2 without redrawing the subject, or upscale 4× with SeedVR2.",
        cta: "Try AI Image Upscaler",
        href: "/ai-image-upscaler",
        stageTitle: "Finishing Suite · Toolbar Actions",
        stageBadge: "3 live tools",
      },
    ],
    stageUi: {
      referenceConnected: "Connected to generation brief",
      referenceLockPill: "Lighting + Material Locked",
      promptDispatchLabel: "Brief",
      comparePrompt:
        "MONO brushed silver headphone with transparent acoustic chamber, crisp studio light.",
      compareClickHint: "Click a model to pick",
      agentHeader: "Berryon Agent",
      agentMention: "@MONO_Dark_Hero",
      agentUserPrompt:
        "Put this exact headphone on three models: 90° profile, neck close-up, and front portrait.",
      agentSteps: [
        "Inspected @MONO_Dark_Hero geometry",
        "Matched gray editorial lighting",
        "Placed 3 lookbook cards on canvas",
      ],
      agentReply:
        "All three lookbook angles are on the board with hinge and dial details preserved.",
      remixToolbar: ["Remix", "Annotate", "Expand", "Decompose", "HD Restore"],
      remixPinNote: "#1 Shift sunlit track to blue-hour wet asphalt; lock shoe & stride",
      remixBefore: "Original · Daylight",
      remixAfter: "Remix · Blue Hour",
      remixToggleHint: "Toggle Remix",
      layersFlatLabel: "Flat photo",
      layersSplitLabel: "6 split layers",
      layersPanelTitle: "Final layers · 6 files",
      layersExportHint: "Transparent PNG / WebP",
      layersNames: [
        "Shea Butter Cream Jar",
        "Rosehip Oil Bottle",
        "Niacinamide Serum",
        "Tinted Sunglasses",
        "Polished Marble Table",
        "Red Velvet Curtain",
      ],
      refineTabs: [
        {
          id: "remove-background",
          label: "Remove BG",
          beforeLabel: "Bathroom scene",
          afterLabel: "Transparent cutout",
          readout: "Alpha PNG · Clean edge mask",
          href: "/ai-background-remover",
          cta: "Try background remover",
        },
        {
          id: "expand-canvas",
          label: "Expand 3:2",
          beforeLabel: "1:1 source",
          afterLabel: "3:2 expanded",
          readout: "1024 × 1024 → 1536 × 1024 · Subject fixed",
          href: "/guides/canvas",
          cta: "See canvas expand",
        },
        {
          id: "upscale",
          label: "4× HD Restore",
          beforeLabel: "384 × 288",
          afterLabel: "1536 × 1152",
          readout: "SeedVR2 · 4× glass & label detail",
          href: "/ai-image-upscaler",
          cta: "Try 4× HD Restore",
        },
      ],
    },
    finaleHeader: {
      eyebrow: "Live Infinite Board",
      title: "Every draft, lookbook, and PNG layer stays on one board.",
      body: "Drag any card below to explore a full MONO visual design board, from prototype and reference swatches to multi-model picks, separated layers, and export-ready campaign visuals.",
      deliverablesCluster: "Final Visual Deliverables",
      deliverablesTitle: "Campaign Pack · 3:2 & 4× Ready",
      deliverablesTag: "PNG / WebP",
      deliverablesRatioTag: "4× HD · 3:2 Expand",
    },
    closingCta: {
      eyebrow: "Start on the canvas",
      title: "Put your next visual design on one board.",
      subtitle: `New accounts start with ${MARKETING_BILLING.signupBalance} of balance. Drop in a product photo, compare image models, remix scenes, and keep every draft and layer together.`,
      primaryCta: "Open canvas",
      secondaryCta: "See pricing",
    },
  },
  "zh-CN": {
    heroStage: {
      boardName: "MONO · 视觉设计画布",
      liveLabel: "画布实时演进",
      zoomLabel: "100%",
      composerPlaceholder: "@MONO + @参考卡：三模型同屏比稿、真人 Lookbook、拆出透明 PNG 图层",
      beats: [
        {
          id: "compare",
          step: "01",
          label: "多模型比稿",
          caption: "同一份需求并发三个图像模型，同屏挑出主图",
          cursorTag: "挑选主图",
          statusPill: "3 组方案已出图",
          agentMention: "@MONO_样机",
          agentPrompt: "用 GPT Image 2、Nano Banana 2 和 Flux 2 Pro 同屏对比三种棚拍光影方案。",
          agentSteps: ["已读取样机与参考卡材质", "已并发调用 3 个图像模型", "已高亮深色轮廓光主图"],
          agentReply: "三组方案已并排放在右侧画布，Nano Banana 2 的喷砂银铝轮廓光最干净。",
        },
        {
          id: "lookbook",
          step: "02",
          label: "Agent 延展套图",
          caption: "@ 引用定稿产品图，生成统一光影的真人佩戴图",
          cursorTag: "延展 Lookbook",
          statusPill: "3 组机位已对齐",
          agentMention: "@MONO_深色主图",
          agentPrompt: "把这副耳机戴到三位模特身上：90° 侧脸、颈挂特写与正面棚拍肖像。",
          agentSteps: [
            "已锁定耳罩结构与旋钮细节",
            "已统一冷灰棚拍光影基调",
            "已在画布排布 3 张 Lookbook",
          ],
          agentReply: "三组真人佩戴套图已生成并排在主图旁，外观细节保持一致。",
        },
        {
          id: "layers",
          step: "03",
          label: "拆图层",
          caption: "一张美妆静物拆出幕布、大理石、墨镜与三款护肤品",
          cursorTag: "分离透明层",
          statusPill: "6 个独立图层",
          agentMention: "@美妆静物原图",
          agentPrompt: "把这张美妆静物拆成可编辑透明图层，方便单独调整每瓶精华的位置。",
          agentSteps: [
            "已分离红丝绒幕布与大理石台面",
            "已提取两支精华瓶、面霜罐与墨镜",
            "已生成 6 个独立透明图层",
          ],
          agentReply: "已拆成 6 个独立透明层，右侧画布可直接点选或单独导出任意物品。",
        },
        {
          id: "remix",
          step: "04",
          label: "画布直修 Remix",
          caption: "点开悬浮工具条直接改光影、换场景、锁主体",
          cursorTag: "画布精修",
          statusPill: "主体零偏移",
          agentMention: "@跑鞋主图",
          agentPrompt: "把日光跑道换成雨夜蓝调城市街面，保持跑鞋与迈步姿态完全不变。",
          agentSteps: [
            "已锁定跑鞋造型与步态轮廓",
            "已执行 #1 标注点蓝调重绘",
            "已在画布生成前后对比视图",
          ],
          agentReply: "已将环境切换为雨夜蓝调街面，鞋身材质与动作细节保持原样。",
        },
      ],
    },
    modelsEyebrow: "前沿图像生成与编辑模型，在同一张画布上并排使用",
    sectionEyebrow: "画布核心能力",
    sectionTitle: "六个图像设计流程，都在同一张画布上完成。",
    sectionSubtitle:
      "参考卡定调、跨模型同屏比稿、画布设计 Agent 延展套图、悬浮工具条直修与拆图层、再到去背景扩图与 4× 高清交付。",
    rows: [
      {
        id: "direction",
        eyebrow: "参考卡定调",
        title: "生成第一张图之前，先锁定光影和材质",
        body: "把白底工程样机拖上画布，连上一张参考卡。喷砂银铝、透明亚克力腔体和冷调棚拍光影会稳定继承到后续每一次生成里。",
        cta: "查看画布工作流",
        href: "/guides/canvas",
        stageTitle: "参考卡 · 材质与布光连线",
        stageBadge: "风格已锁定",
      },
      {
        id: "compare",
        eyebrow: "多模型同屏比稿",
        title: "一份需求并发三模型，并排选出最优解",
        body: "把同一条 brief 同时发给 GPT Image 2、Nano Banana 2 与 Flux 2 Pro。质感、光影和构图同屏对比，选定主稿的同时保留其余草稿随时复用。",
        cta: "对比 GPT Image 2 与香蕉2",
        href: "/gpt-image-2-vs-nano-banana-2",
        stageTitle: "并行出图 · 3 模型对比",
        stageBadge: "点击切换选中稿",
      },
      {
        id: "lookbook",
        eyebrow: "画布设计 Agent",
        title: "看得懂整张画布的专属设计 Agent",
        body: "在右侧对话里直接 @ 画布上的定稿卡片。Agent 会读取产品结构与当前选区，规划机位，把风格统一的真人佩戴 Lookbook 直接排上画布。",
        cta: "打开画布体验 Agent",
        href: "/app",
        stageTitle: "设计 Agent · 实时感知画布选区",
        stageBadge: "已生成 3 张套图",
      },
      {
        id: "remix",
        eyebrow: "画布直接精修",
        title: "点选图片直接 Remix，或落点标注重绘",
        body: "选中任意图片就会弹出悬浮工具条。落一个编号标注或点击 Remix，就能把日光跑道上的跑鞋切到雨夜蓝调街景，同时牢牢锁住鞋型与动作。",
        cta: "了解画布 Remix",
        href: "/guides/canvas",
        stageTitle: "悬浮工具条 · 标注重绘与 Remix",
        stageBadge: "点击切换前后对比",
      },
      {
        id: "layers",
        eyebrow: "拆图层",
        title: "一张美妆静物，拆成 6 个透明图层",
        body: "对复杂商业静物点一下「拆图层」，自动分离出红丝绒背景、抛光大理石台面、墨镜、两支滴管精华瓶与面霜罐，每个物体都能独立移动或导出。",
        cta: "体验图片拆图层",
        href: "/image-layer-separator",
        stageTitle: "图层拆解 · 6 个独立透明层",
        stageBadge: "悬停或切换平铺/拆解",
      },
      {
        id: "refine",
        eyebrow: "交付精修工具条",
        title: "去背景、扩图、4× 高清修复都在工具条里",
        body: "悬浮工具条内置高频后期能力：抠出干净的透明主体、把 1:1 方图自然拉宽到 3:2 而不重绘主体，或者用 SeedVR2 4× 还原玻璃与纸张纹理。",
        cta: "试试 4× 高清修复",
        href: "/ai-image-upscaler",
        stageTitle: "精修工具条 · 三项实时演示",
        stageBadge: "点击切换 3 项工具",
      },
    ],
    stageUi: {
      referenceConnected: "已连线至当前生成需求",
      referenceLockPill: "光影 + 材质已锁定",
      promptDispatchLabel: "需求 Brief",
      comparePrompt: "MONO 喷砂银铝与透明声学腔体头戴耳机，冷色棚拍轮廓光质感。",
      compareClickHint: "点选卡片切换定稿",
      agentHeader: "Berryon Agent",
      agentMention: "@MONO_深色主图",
      agentUserPrompt: "把这副耳机戴到三位模特身上：90° 侧脸、颈挂特写与正面棚拍肖像。",
      agentSteps: [
        "已读取 @MONO_深色主图 结构细节",
        "已对齐冷灰棚拍光影基调",
        "已在画布排布 3 张 Lookbook 成片",
      ],
      agentReply: "三组真人佩戴图已放上画布，耳罩铰链与滚轮细节保持完全一致。",
      remixToolbar: ["Remix", "标注重绘", "扩图", "拆图层", "高清修复"],
      remixPinNote: "#1 将日光跑道切换为雨夜蓝调湿地，保持跑鞋与步态不变",
      remixBefore: "原图 · 日光跑道",
      remixAfter: "Remix · 雨夜蓝调",
      remixToggleHint: "切换 Remix 效果",
      layersFlatLabel: "原始合成图",
      layersSplitLabel: "6 层透明拆解",
      layersPanelTitle: "拆分图层 · 6 个文件",
      layersExportHint: "独立透明图层",
      layersNames: [
        "乳木果霜罐",
        "玫瑰果油精华瓶",
        "烟酰胺滴管精华",
        "茶色金属框墨镜",
        "抛光黑大理石台面",
        "红丝绒背景幕布",
      ],
      refineTabs: [
        {
          id: "remove-background",
          label: "去背景",
          beforeLabel: "浴室场景原图",
          afterLabel: "透明主体抠图",
          readout: "透明 PNG · 边缘干净利落",
          href: "/ai-background-remover",
          cta: "试试 AI 去背景",
        },
        {
          id: "expand-canvas",
          label: "3:2 扩图",
          beforeLabel: "1:1 方图",
          afterLabel: "3:2 横版扩展",
          readout: "1024 × 1024 → 1536 × 1024 · 主体零重绘",
          href: "/guides/canvas",
          cta: "查看画布扩图",
        },
        {
          id: "upscale",
          label: "4× 高清修复",
          beforeLabel: "384 × 288",
          afterLabel: "1536 × 1152",
          readout: "SeedVR2 · 4× 玻璃棱纹与纸标细节还原",
          href: "/ai-image-upscaler",
          cta: "试试 4× 高清修复",
        },
      ],
    },
    finaleHeader: {
      eyebrow: "可交互无限画布全景",
      title: "草稿、套图和透明图层都留在这张画布上。",
      body: "试着拖拽下方任意卡片，体验完整的 MONO 视觉设计画布：从样机参考、三模型比稿、真人 Lookbook、5 个透明分层到可直接交付的精修成图。",
      deliverablesCluster: "定稿视觉与多尺寸交付",
      deliverablesTitle: "商业定稿 · 4× 精修与透明交付包",
      deliverablesTag: "导出 PNG / WebP",
      deliverablesRatioTag: "4× 高清 · 3:2 延展",
    },
    closingCta: {
      eyebrow: "现在就开始",
      title: "把你的下一组视觉设计，搬进同一张画布。",
      subtitle: `新账户注册时有 ${MARKETING_BILLING.signupBalance} 余额。拖入一张产品图，在画布里比稿、延展套图、Remix 精修并拆出透明图层，过程稿和定稿都留在同一张画布上。`,
      primaryCta: "打开画布",
      secondaryCta: "查看定价",
    },
  },
  ja: {
    heroStage: {
      boardName: "MONO · ビジュアルデザインキャンバス",
      liveLabel: "キャンバスライブ",
      zoomLabel: "100%",
      composerPlaceholder:
        "@MONO + @リファレンス：3モデル並列比較、ルックブック展開、透過PNGレイヤー分解",
      beats: [
        {
          id: "compare",
          step: "01",
          label: "モデル比較",
          caption: "1つの指示を3つの画像モデルへ同時送信して比較",
          cursorTag: "採用カット選択",
          statusPill: "3案を生成完了",
          agentMention: "@MONO_試作",
          agentPrompt: "GPT Image 2・Nano Banana 2・Flux 2 Pro で3パターンの照明を比較して。",
          agentSteps: [
            "試作写真と参照カードを読み込み",
            "3モデルへ並列生成を実行",
            "暗背景リム光カットを選定",
          ],
          agentReply: "3案をキャンバスに並べました。Nano Banana 2 の金属リム光が最もシャープです。",
        },
        {
          id: "lookbook",
          step: "02",
          label: "ルックブック",
          caption: "@メンションで同じ製品を3名へ一貫着用",
          cursorTag: "シリーズ展開",
          statusPill: "3アングル統一",
          agentMention: "@MONO_Hero",
          agentPrompt: "このヘッドホンを3名に着用させ、90°横顔・首掛け・正面を作成。",
          agentSteps: [
            "造形・ヒンジ構造を固定",
            "グレー基調の照明トーンを統一",
            "キャンバスに3カットを配置",
          ],
          agentReply: "パーツの造形を保ったまま、3アングルのルックブックを配置しました。",
        },
        {
          id: "layers",
          step: "03",
          label: "レイヤー分解",
          caption: "ボトル・クリーム・サングラス・大理石と幕布を分離",
          cursorTag: "レイヤー分離",
          statusPill: "6透過レイヤー",
          agentMention: "@コスメ静物",
          agentPrompt: "このスキンケア写真を編集可能な6つの透過レイヤーに分解して。",
          agentSteps: [
            "ベルベット幕布と大理石面を分離",
            "ボトル2本・クリーム・サングラスを抽出",
            "6枚の透過レイヤーを配置完了",
          ],
          agentReply: "6つの独立レイヤーに分解しました。各パーツを個別に動かして書き出せます。",
        },
        {
          id: "remix",
          step: "04",
          label: "Remix & 仕上げ",
          caption: "ツールバーから直接シーン変更とディテール復元",
          cursorTag: "シーン編集",
          statusPill: "被写体を固定",
          agentMention: "@ランシューズ",
          agentPrompt: "靴と走りは保ったまま、昼のトラックを雨上がりのブルーアワー街路へ変更。",
          agentSteps: [
            "シューズ形状とストライドを固定",
            "ピン #1 のブルーアワー Remix を適用",
            "キャンバス上で前後比較を表示",
          ],
          agentReply: "被写体を崩さず、雨夜のブルーアワーシーンへ切り替えました。",
        },
      ],
    },
    modelsEyebrow: "主要な画像生成・編集モデルを、すべて同じキャンバスで",
    sectionEyebrow: "キャンバスのワークフロー",
    sectionTitle: "6つの画像制作工程を、1枚のキャンバスに。",
    sectionSubtitle:
      "参照カードでのトーン固定、複数モデル比較、キャンバス対応エージェント、直接Remix編集、透過レイヤー分解、仕上げツールまで1か所で完結します。",
    rows: [
      {
        id: "direction",
        eyebrow: "リファレンスカード",
        title: "最初の生成前に、光と素材感を固定する",
        body: "白背景の試作写真をキャンバスに置き、リファレンスカードと接続。銀アルミや透明アクリル、寒色ライトの質感を出稿ごとに崩さず保ちます。",
        cta: "キャンバスを開く",
        href: "/app",
        stageTitle: "リファレンスカード · 素材と照明",
        stageBadge: "スタイル固定済",
      },
      {
        id: "compare",
        eyebrow: "マルチモデル比較",
        title: "1つの指示を3モデルへ送り、並べて選ぶ",
        body: "同じブリーフを GPT Image 2、Nano Banana 2、Flux 2 Pro へ一括送信。質感や構図を並べて比較し、下書きを残したまま採用案を選べます。",
        cta: "GPT Image 2 を詳しく見る",
        href: "/gpt-image-2",
        stageTitle: "並列生成 · 3モデル比較",
        stageBadge: "クリックで切替",
      },
      {
        id: "lookbook",
        eyebrow: "デザインエージェント",
        title: "キャンバス全体を理解するエージェントと共作",
        body: "チャットで画像を @ メンションするだけ。選択中の製品形状を保ったまま、90°横顔・首掛け・正面の着用ルックブックをキャンバス上に直接並べます。",
        cta: "エージェントと始める",
        href: "/app",
        stageTitle: "デザインエージェント · 選択範囲を認識",
        stageBadge: "3カット配置済",
      },
      {
        id: "remix",
        eyebrow: "キャンバス直接編集",
        title: "カードを選んで、そのまま Remix やピン指定編集",
        body: "画像をクリックするとフローティングツールバーが表示。ピンを打つか Remix を押すだけで、シューズと走りを保ったまま昼のトラックを雨夜の街へ移せます。",
        cta: "キャンバスで試す",
        href: "/app",
        stageTitle: "フローティングツールバー · ピン & Remix",
        stageBadge: "クリックで比較",
      },
      {
        id: "layers",
        eyebrow: "レイヤー分解",
        title: "1枚のコスメ写真を、6つの透過レイヤーへ分解",
        body: "コスメのスタジオ写真に「レイヤー分解」を実行。ベルベット幕布、大理石天板、サングラス、美容液ボトル2本、クリームジャーを独立レイヤーに分離して自由に配置・書き出しできます。",
        cta: "レイヤー分解を試す",
        href: "/image-layer-separator",
        stageTitle: "レイヤー分解 · 6つの透過レイヤー",
        stageBadge: "ホバーまたは切替",
      },
      {
        id: "refine",
        eyebrow: "仕上げツールバー",
        title: "背景削除、3:2拡張、4倍高画質化",
        body: "切り抜き透過、被写体を描き直さない 1:1→3:2 拡張、SeedVR2 による4倍ディテール復元まで、すべて同じツールバーから完結します。",
        cta: "4倍高画質化を試す",
        href: "/ai-image-upscaler",
        stageTitle: "仕上げツール · 3つのライブデモ",
        stageBadge: "3ツール切替可",
      },
    ],
    stageUi: {
      referenceConnected: "生成ブリーフに連携中",
      referenceLockPill: "光・素材感を固定",
      promptDispatchLabel: "ブリーフ",
      comparePrompt: "銀アルミと透明チャンバーのMONOヘッドホン、シャープなスタジオ光。",
      compareClickHint: "カードをクリックして選択",
      agentHeader: "Berryon Agent",
      agentMention: "@MONO_Hero",
      agentUserPrompt: "このヘッドホンを3名に着用させ、90°横顔・首掛け・正面の3カットを作成。",
      agentSteps: [
        "@MONO_Hero の造形を読み込み完了",
        "グレー基調の照明トーンを統一",
        "キャンバスに3カットを配置完了",
      ],
      agentReply: "パーツの造形を保ったまま、3アングルのルックブックを配置しました。",
      remixToolbar: ["Remix", "注釈編集", "拡張", "レイヤー分解", "高画質化"],
      remixPinNote: "#1 昼のトラックを雨上がりのブルーアワーへ変更（靴と走りは維持）",
      remixBefore: "元画像 · 日中",
      remixAfter: "Remix · ブルーアワー",
      remixToggleHint: "Remix を切替",
      layersFlatLabel: "合成写真",
      layersSplitLabel: "6透過レイヤー",
      layersPanelTitle: "分解レイヤー · 6ファイル",
      layersExportHint: "透過 PNG / WebP",
      layersNames: [
        "シアバタークリーム",
        "ローズヒップオイル瓶",
        "ナイアシンアミド美容液",
        "ティントサングラス",
        "大理石テーブル面",
        "赤ベルベット背景",
      ],
      refineTabs: [
        {
          id: "remove-background",
          label: "背景削除",
          beforeLabel: "元のシーン",
          afterLabel: "透過切り抜き",
          readout: "透過PNG · なめらかな輪郭",
          href: "/ai-background-remover",
          cta: "背景削除を試す",
        },
        {
          id: "expand-canvas",
          label: "3:2 拡張",
          beforeLabel: "1:1 元画像",
          afterLabel: "3:2 拡張",
          readout: "1024×1024 → 1536×1024 · 主体維持",
          href: "/app",
          cta: "キャンバスで拡張",
        },
        {
          id: "upscale",
          label: "4倍高画質化",
          beforeLabel: "384 × 288",
          afterLabel: "1536 × 1152",
          readout: "SeedVR2 · 4倍ディテール復元",
          href: "/ai-image-upscaler",
          cta: "4倍高画質化を試す",
        },
      ],
    },
    finaleHeader: {
      eyebrow: "インタラクティブ無限キャンバス",
      title: "下書き、ルックブック、透過レイヤーまで1枚のボードに。",
      body: "下のカードをドラッグして、試作写真・参照カード・モデル比較・5レイヤー分解・書き出し用ビジュアルまで制作全体を体感できます。",
      deliverablesCluster: "05 · 最終ビジュアル & 書き出しセット",
      deliverablesTitle: "キャンペーン定稿 · 4× / 3:2 対応",
      deliverablesTag: "PNG / WEBP 書き出し",
      deliverablesRatioTag: "4倍高画質 · 3:2 拡張",
    },
    closingCta: {
      eyebrow: "キャンバスで始める",
      title: "次のビジュアル制作を、1枚のボードで。",
      subtitle: `新規登録で ${MARKETING_BILLING.signupBalance} の残高が付きます。商品写真を1枚置くだけで、比較・Remix・透過レイヤー分解まですべて残ります。`,
      primaryCta: "キャンバスを開く",
      secondaryCta: "料金を見る",
    },
  },
  ko: {
    heroStage: {
      boardName: "MONO · 비주얼 디자인 캔버스",
      liveLabel: "캔버스 라이브",
      zoomLabel: "100%",
      composerPlaceholder: "@MONO + @레퍼런스: 3모델 비교, 에이전트 룩북, 투명 PNG 레이어 분리",
      beats: [
        {
          id: "compare",
          step: "01",
          label: "모델 비교",
          caption: "브리프 하나로 3개 이미지 모델을 나란히 비교",
          cursorTag: "메인 컷 선택",
          statusPill: "3개 결과 완료",
          agentMention: "@MONO_시제품",
          agentPrompt: "GPT Image 2, Nano Banana 2, Flux 2 Pro로 스튜디오 조명 3안을 비교해줘.",
          agentSteps: [
            "시제품 및 레퍼런스 카드 분석 완료",
            "3개 이미지 모델 병렬 생성 완료",
            "다크 림라이트 메인 컷 선택",
          ],
          agentReply:
            "세 모델 결과를 캔버스에 배치했습니다. Nano Banana 2의 금속 질감이 가장 선명합니다.",
        },
        {
          id: "lookbook",
          step: "02",
          label: "에이전트 룩북",
          caption: "@멘션으로 같은 제품을 모델 3명에게 일관 착용",
          cursorTag: "시리즈 확장",
          statusPill: "3컷 스타일 일치",
          agentMention: "@MONO_Hero",
          agentPrompt: "이 헤드폰을 모델 세 명에게 90° 측면, 목 클로즈업, 정면으로 착용시켜줘.",
          agentSteps: [
            "헤드폰 힌지·다이얼 형태 고정",
            "그레이 에디토리얼 조명 톤 맞춤",
            "캔버스에 룩북 3컷 배치 완료",
          ],
          agentReply: "제품 형태를 그대로 유지한 3가지 룩북 컷을 보드에 올렸습니다.",
        },
        {
          id: "layers",
          step: "03",
          label: "레이어 분리",
          caption: "보틀·크림·선글라스·대리석과 커튼을 6개 레이어로 분리",
          cursorTag: "레이어 분해",
          statusPill: "6개 투명 레이어",
          agentMention: "@스킨케어_원본",
          agentPrompt: "이 코스메틱 스틸을 편집 가능한 6개 투명 레이어로 분리해줘.",
          agentSteps: [
            "벨벳 커튼과 대리석 상판 분리",
            "세럼 보틀 2종·크림·선글라스 추출",
            "6개 투명 레이어 캔버스 배치",
          ],
          agentReply:
            "6개 독립 레이어로 분리했습니다. 각 오브젝트를 바로 이동하거나 내보낼 수 있습니다.",
        },
        {
          id: "remix",
          step: "04",
          label: "Remix & 보정",
          caption: "툴바에서 바로 배경·조명 전환과 4배 복원",
          cursorTag: "직접 편집 중",
          statusPill: "피사체 고정",
          agentMention: "@러닝화_메인",
          agentPrompt: "신발과 보폭은 고정하고 햇빛 트랙을 비 오는 블루아워 도심으로 바꿔줘.",
          agentSteps: [
            "러닝화 디테일 및 보폭 고정",
            "핀 #1 블루아워 Remix 적용",
            "캔버스 전후 비교 뷰 동기화",
          ],
          agentReply: "신발 형태를 유지한 채 비 오는 블루아워 거리 분위기로 전환했습니다.",
        },
      ],
    },
    modelsEyebrow: "최신 이미지 생성·편집 모델이 하나의 캔버스에 준비되어 있습니다",
    sectionEyebrow: "캔버스 핵심 기능",
    sectionTitle: "여섯 가지 이미지 디자인 흐름을 한 캔버스에.",
    sectionSubtitle:
      "레퍼런스 고정, 멀티 모델 비교, 캔버스 인식 에이전트, 직접 Remix 편집, 투명 레이어 분해, 마무리 도구까지 한 보드에서 끝냅니다.",
    rows: [
      {
        id: "direction",
        eyebrow: "레퍼런스 카드",
        title: "첫 생성 전에 빛과 재질을 먼저 고정하세요",
        body: "흰 배경 시제품 사진을 캔버스에 올리고 레퍼런스 카드에 연결하세요. 브러시드 알루미늄과 투명 아크릴, 차가운 스튜디오 광원이 매 생성마다 일관되게 유지됩니다.",
        cta: "캔버스 열기",
        href: "/app",
        stageTitle: "레퍼런스 카드 · 재질 & 조명 연결",
        stageBadge: "스타일 고정됨",
      },
      {
        id: "compare",
        eyebrow: "멀티 모델 비교",
        title: "브리프 하나로 세 모델을 나란히 비교",
        body: "GPT Image 2, Nano Banana 2, Flux 2 Pro에 같은 브리프를 동시에 보내세요. 질감과 구도를 한눈에 비교해 메인 컷을 고르고 초안도 그대로 보관합니다.",
        cta: "GPT Image 2 보기",
        href: "/gpt-image-2",
        stageTitle: "병렬 생성 · 3모델 비교",
        stageBadge: "클릭하여 선택",
      },
      {
        id: "lookbook",
        eyebrow: "캔버스 디자인 에이전트",
        title: "보드 전체를 이해하는 에이전트와 협업하세요",
        body: "채팅에서 이미지 카드를 @로 멘션하세요. 에이전트가 선택된 제품 형태를 읽고 90° 측면·목 클로즈업·정면 룩북을 캔버스 위에 바로 배치합니다.",
        cta: "에이전트와 시작하기",
        href: "/app",
        stageTitle: "디자인 에이전트 · 선택 영역 인식",
        stageBadge: "3컷 배치 완료",
      },
      {
        id: "remix",
        eyebrow: "캔버스 직접 편집",
        title: "이미지를 클릭해 바로 Remix하거나 핀으로 부분 편집",
        body: "카드를 누르면 플로팅 툴바가 열립니다. 핀을 찍거나 Remix를 눌러 제품과 보폭을 그대로 둔 채 햇빛 트랙을 비 오는 블루아워 거리로 바꿀 수 있습니다.",
        cta: "캔버스에서 써보기",
        href: "/app",
        stageTitle: "플로팅 툴바 · 핀 & Remix",
        stageBadge: "클릭하여 비교",
      },
      {
        id: "layers",
        eyebrow: "레이어 분리",
        title: "코스메틱 화보 한 장을 6개 투명 레이어로 분리",
        body: "스킨케어 스튜디오 컷에서 레이어 분리를 누르면 벨벳 커튼, 대리석 테이블, 선글라스, 세럼 보틀 2종과 크림 자가 각각 독립 레이어로 분리됩니다.",
        cta: "레이어 분리 해보기",
        href: "/image-layer-separator",
        stageTitle: "레이어 분해 · 6개 투명 레이어",
        stageBadge: "호버 또는 전환",
      },
      {
        id: "refine",
        eyebrow: "툴바 마무리 도구",
        title: "배경 제거, 3:2 확장, 4배 고화질 복원",
        body: "투명 컷아웃 추출, 피사체를 다시 그리지 않는 1:1→3:2 확장, SeedVR2 4배 디테일 복원까지 플로팅 툴바에서 바로 끝납니다.",
        cta: "4배 고화질 복원 해보기",
        href: "/ai-image-upscaler",
        stageTitle: "마무리 툴바 · 3가지 라이브 데모",
        stageBadge: "3개 도구 전환",
      },
    ],
    stageUi: {
      referenceConnected: "생성 브리프에 연결됨",
      referenceLockPill: "조명 + 재질 고정",
      promptDispatchLabel: "브리프",
      comparePrompt: "브러시드 실버 알루미늄과 투명 챔버의 MONO 헤드폰, 선명한 스튜디오 조명.",
      compareClickHint: "카드를 눌러 선택",
      agentHeader: "Berryon Agent",
      agentMention: "@MONO_Hero",
      agentUserPrompt: "이 헤드폰을 모델 세 명에게 90° 측면, 목 클로즈업, 정면으로 착용시켜줘.",
      agentSteps: [
        "@MONO_Hero 제품 구조 분석 완료",
        "그레이 에디토리얼 조명 톤 맞춤",
        "캔버스에 룩북 3컷 배치 완료",
      ],
      agentReply: "힌지와 다이얼 디테일을 유지한 3가지 룩북 컷을 보드에 올렸습니다.",
      remixToolbar: ["Remix", "주석 편집", "확장", "레이어 분리", "고화질 복원"],
      remixPinNote: "#1 햇빛 트랙을 비 오는 블루아워 도심으로 전환 (신발·보폭 고정)",
      remixBefore: "원본 · 주간",
      remixAfter: "Remix · 블루아워",
      remixToggleHint: "Remix 전환",
      layersFlatLabel: "합성 원본",
      layersSplitLabel: "6개 투명 레이어",
      layersPanelTitle: "분리 레이어 · 6개 파일",
      layersExportHint: "투명 PNG / WebP",
      layersNames: [
        "시어버터 크림 자",
        "로즈힙 오일 보틀",
        "나이아신아마이드 세럼",
        "틴트 선글라스",
        "대리석 테이블 상판",
        "레드 벨벳 커튼",
      ],
      refineTabs: [
        {
          id: "remove-background",
          label: "배경 제거",
          beforeLabel: "원본 장면",
          afterLabel: "투명 컷아웃",
          readout: "투명 PNG · 깔끔한 외곽선",
          href: "/ai-background-remover",
          cta: "배경 제거 해보기",
        },
        {
          id: "expand-canvas",
          label: "3:2 확장",
          beforeLabel: "1:1 원본",
          afterLabel: "3:2 확장",
          readout: "1024×1024 → 1536×1024 · 피사체 유지",
          href: "/app",
          cta: "캔버스에서 확장",
        },
        {
          id: "upscale",
          label: "4× 고화질 복원",
          beforeLabel: "384 × 288",
          afterLabel: "1536 × 1152",
          readout: "SeedVR2 · 4배 질감 복원",
          href: "/ai-image-upscaler",
          cta: "4배 복원 해보기",
        },
      ],
    },
    finaleHeader: {
      eyebrow: "인터랙티브 무한 캔버스",
      title: "모든 초안, 룩북, 투명 레이어가 한 보드에 모입니다.",
      body: "아래 카드를 직접 드래그해 보세요. 시제품과 레퍼런스부터 모델 비교, 룩북, 투명 레이어 분해, 최종 비주얼 세트까지 하나의 캔버스에 연결됩니다.",
      deliverablesCluster: "05 · 최종 비주얼 & 내보내기 세트",
      deliverablesTitle: "캠페인 확정 팩 · 4× / 3:2 대응",
      deliverablesTag: "PNG / WEBP 내보내기",
      deliverablesRatioTag: "4× 고화질 · 3:2 확장",
    },
    closingCta: {
      eyebrow: "캔버스에서 시작하기",
      title: "다음 비주얼 디자인을 하나의 보드에서 완성하세요.",
      subtitle: `가입 시 ${MARKETING_BILLING.signupBalance} 잔액이 제공됩니다. 제품 사진 한 장으로 모델 비교, Remix 편집, 투명 레이어 분리까지 한곳에 쌓아 두세요.`,
      primaryCta: "캔버스 열기",
      secondaryCta: "요금 보기",
    },
  },
};
