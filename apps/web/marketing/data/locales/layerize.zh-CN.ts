import { MARKETING_PRICES as PRICES } from "../../lib/marketing-price";
export const zhImageLayerSeparatorCopy = {
  seoTitle: "AI 图层分离：把平图拆成可编辑图层 | Berryon",
  seoDescription:
    "用 AI 图层分离把一张平图拆成透明 PNG 图层和重建背景。预览每一层，下载 ZIP，或在 Berryon 画布上继续改。",
  eyebrow: "AI 图层分离",
  h1Lead: "把一张平图拆成还能继续改的图层。",
  h1Accent: "平图进去，可编辑图层出来。",
  lede: "上传一张完成图，把背景、主体、商品、道具和前景细节拆成独立图层。先预览真实输出，再下载或在画布上继续改。",
  primaryCta: "选择模型，开始拆层",
  secondaryCta: "查看真实图层输出 ↓",
  outputAriaLabel: "图层分离输出",
  outputs: [
    ["01", "透明图层", "主体和物件各成一个可独立移动的图层。"],
    ["02", "重建背景", "被挡住的区域会补上，前景才能挪开。"],
    ["03", "位置信息", "每一层保留顺序和在画布上的位置。"],
    ["04", "可带走的下载", "单层 PNG，或整叠图层打成 ZIP。"],
  ],
  stats: [
    ["2", "分层模型", "Seedream Layerize + Bria AD Delayer"],
    ["tested", "实测图层", "来自已发布的源图"],
    ["PNG + ZIP", "可带走的输出", "下载单层或完整结果"],
  ],
  outputEyebrow: "真实测试输出",
  outputTitle: "一张源图，拆出七个能继续用的图层。",
  outputBody:
    "这组化妆品静物拆出七层：底场景、帘幕、大理石台面、眼镜、两支瓶子和面霜罐。透明物件与重建背景是分开的。",
  whatEyebrow: "这个工具做什么",
  whatTitle: "AI 重建出的可编辑图层。",
  whatItems: [
    {
      title: "图层分离 vs 抠图 / 背景移除",
      body: "抠图通常只留下一个主体。图层分离会给出多个独立视觉单元，外加一张能用的背景。如果只要一张主体，用更简单的 AI 背景移除。",
      linkHref: "/ai-background-remover",
      linkLabel: "打开 AI 背景移除",
    },
    {
      title: "可编辑重建 vs 原 PSD",
      body: "图一旦压平，原来的隐藏图层就没了。模型推断一套新的语义图层，并生成被挡住的像素。这套重建用于编辑。",
    },
    {
      title: "自动层数 vs 硬凑层数",
      body: "模型按画面结构选有用的层数，不会为了凑数字造空层。边界清楚的图通常更稳。",
    },
  ],
  jobsEyebrow: "图层会改掉的四类工作",
  jobsTitle: "从你要改的那一步开始。",
  jobs: [
    ["电商主图 / 商品活动", "挪瓶子、换背景、把道具拿到下一季广告里复用。"],
    ["海报和封面", "把主体、标题区、装饰和背景分开，再改版式。"],
    ["运动和视差", "把前景、中景、背景做成独立的动画或合成素材。"],
    ["AI 生图修补", "只修生成图里的一个物件，不必整帧重画。"],
  ],
  workflowEyebrow: "画布工作流",
  workflowTitle: "生成、对比、拆层，再交出去。",
  workflowBody: `选择模型、上传平图、检查返回图层，再下载或在画布上继续编辑。Seedream 按生成的每个图层收费 ${PRICES.layerizePerLayer}；Bria 每次成功拆层 ${PRICES.briaDelayer}。重建的图层不是原始 Photoshop 源文件。`,
  workflowSteps: [
    ["把静帧放到画布上", "用现成的商品静物，或先用 GPT Image 2 / 香蕉2 生成，并留在同一块画板上。"],
    ["运行图层分离", "可以先在本页试，或在画布上对选中静帧执行拆层。"],
    ["检查每一张透明 PNG", "丢掉无用层。发丝、玻璃、logo 和小字要放大看。"],
    ["当场重组", "换背景、挪道具、藏标题或重新裁切。每个图层都是独立的画布对象。"],
    [
      "可选：高清修复重要裁切层",
      "模型可能归一化画布并裁切物件，小物件像素会少于源图。交付需要更高分辨率时，再对重要图层进行高清修复。",
    ],
    ["可选：运动测试", "把新主图交给 Seedance 2.0。公开视频页仍是 Seedance 2.0，不是 2.5。"],
  ],
  workflowLinks: [
    { href: "/gpt-image-2", label: "用 GPT Image 2 生成静帧" },
    { href: "/nano-banana-2", label: "用香蕉2生成静帧" },
    { href: "/seedream-5-pro-layerize", label: "看四组已发布测试" },
    { href: "/seedance-2-0", label: "用 Seedance 2.0 做运动测试" },
    { href: "/prompts", label: "商品静物提示词" },
    { href: "/pricing", label: "价格" },
  ],
  modelEyebrow: "按用途选择分层模型",
  modelTitle: "Seedream 拆场景，Bria 拆广告。",
  modelBody:
    "Seedream 5.0 Pro Layerize 适合主体、道具和背景；Bria AD Delayer 偏重广告里的文字和简单设计形状。两个模型在同一工具里返回结果，选择前可以查看各自的实测和限制。",
  modelCta: "阅读 Seedream Layerize 测试 →",
  faqEyebrow: "图层分离常见问题",
  faqTitle: "把一张图拆成很多层之前",
  faqBody: "关于图层提取、背景重建、下载、画质，以及 AI 能恢复什么。",
  faqChips: ["AI 图层分离", "透明 PNG 图层", "重建背景"],
  faqs: [
    {
      question: "什么是 AI 图层分离？",
      answer:
        "AI 图层分离分析一张平图，返回多个有用的视觉部分：主体、商品、道具、文字区、前景细节，以及重建背景。每一层都可以单独编辑或下载。",
    },
    {
      question: "图层分离和抠图 / 背景移除有什么区别？",
      answer:
        "抠图通常只分离一个前景主体。图层分离给出更深的图层栈：多个独立元素，外加可用的背景，所以你可以移动、隐藏、替换或导出画面里的多个部分。",
    },
    {
      question: "它能还原我原来的 Photoshop 图层吗？",
      answer:
        "不能。压平后的图里没有原来的隐藏图层。模型推断一套新的可编辑图层，并生成被前景挡住的像素。把它当作可编辑的重建。",
    },
    {
      question: "会拆出多少层？",
      answer:
        "层数由模型和源图结构自动决定。已发布的 Seedream 测试分别返回 4、5、7、8、10 层，包含重建背景。Bria 按广告元素拆分，还可能返回识别出的文字和设计形状。",
    },
    {
      question: "可以下载拆出来的图层吗？",
      answer: "可以。单层透明 PNG，或带图层清单的完整 ZIP。在画布上，这些图层也会作为对象放好。",
    },
    {
      question: "拆一次层要多少钱？",
      answer: `Seedream 按生成的每个图层收费 ${PRICES.layerizePerLayer}。每次运行最多预留 ${PRICES.layerizeReserve}，未使用的部分会退回。Bria 每次成功拆层 ${PRICES.briaDelayer}。`,
    },
    {
      question: "即梦和 Seedream Layerize 是一回事吗？",
      answer:
        "不是。即梦是字节的消费级创作应用。本页讲的是 Seedream 5.0 Pro 的 Layerize 能力，在 Berryon 画布上运行。Berryon 不是即梦国际版官网。",
    },
    {
      question: "怎样把一张图片转换成多个图层？",
      answer:
        "上传一张压平的 JPG、PNG 或 WebP，运行 AI 图层分离，再检查重建背景和透明物件层。可以单独下载 PNG，也可以下载完整 ZIP。",
    },
    {
      question: "JPG 可以转换成图层吗？",
      answer:
        "可以。模型会把 JPG 重建成新的语义图层栈。JPG 不包含原始图层数据，所以结果是 AI 重建的图层。",
    },
    {
      question: "为什么拆出来的图层像素比源图少？",
      answer:
        "模型可能归一化工作画布，并把透明物件裁到有效范围。小物件因此不需要整张源图像素。最终交付需要更高分辨率时，再对重要输出进行高清修复。",
    },
  ],
  closeEyebrow: "两个模型，同一个分层工具",
  closeTitle: "把一张图拆成能改的图层。",
  closeBody: "上传一张图，检查每一层，只留下能让下一步更好改的素材。",
  closeCta: "现在拆一张图 ↑",
} as const;

export const zhSeedreamLayerizeCopy = {
  seoTitle: "Seedream 5.0 Pro Layerize：平图拆成可编辑图层 | Berryon",
  seoDescription:
    "Seedream 5.0 Pro Layerize 把平图拆成可编辑透明图层和重建背景。查看已发布测试，再打开图层分离。这不是即梦。",
  eyebrow: "新 · AI 图层分离",
  h1Lead: "Seedream 5.0 Pro Layerize。",
  h1Accent: "平图进来。可编辑图层出去。",
  ledeBefore:
    "Seedream 5.0 Pro Layerize 把一张平图拆成重建背景和可编辑的透明图层。工具优先的工作流请打开",
  ledeLinkLabel: "AI 图层分离",
  ledeAfter: "。即梦是字节消费级应用；这里跑的是 Seedream Layerize。",
  primaryCta: "打开图层分离工具",
  secondaryCta: "查看全部真实测试 ↓",
  heroSourceLabel: "原始平图",
  heroLayersLabel: "可编辑图层",
  heroBackgroundLabel: "重建背景",
  proofHandoffEyebrow: "工具优先",
  proofHandoffTitle: "打开图层分离工具，试用 Seedream Layerize。",
  proofHandoffBody:
    "上面是已发布的真实测试。请到图层分离工具上传你自己的平图，并选用 Seedream 5.0 Pro Layerize。",
  proofHandoffCta: "打开图层分离工具 →",
  factDetails: [
    ["≤17", "每次 API 调用的总层数（含底图）", "APIMart：1 张底图 + 最多 16 张透明 PNG 图层"],
    ["tested", "我们实测的图层", "来自成功输入"],
    [`${PRICES.layerizePerLayer}`, "Berryon 每个生成的图层", "按生成层数计费"],
  ],
  exampleNotes: {
    "watch-still-life":
      "2026 年 10 月 22 日跑出。两只腕表各自拆成透明图层，被挡住的深色台面做了重建。右上角一小块边缘碎片也单独成层。补上的台面是生成内容。",
    "creative-workspace":
      "相机、咖啡杯、笔记本、两本本子、网格便条、铅笔和干净桌面背景，拆成八层。2026 年 8 月 14 日。",
    "great-wave":
      "模型把北斋的主浪、下层浪、海、富士山、题款、三艘船和天空拆成十个语义艺术图层。2026 年 8 月 14 日。",
    "apollo-11": "宇航员、旗帜、登月舱、深空和重建月面，拆成五个纪录片式图层。2026 年 8 月 14 日。",
  },
  cardLabels: {
    background: "重建背景",
    finalHeading: "最终图层",
    finalLayers: "层",
    moreLayers: "更多图层",
    original: "原始平图",
    separateLayers: "分开的图层",
    source: "来源：",
  },
  decomposeEyebrow: "比抠图更进一步",
  decomposeTitle: "它把整个场景拆成图层。",
  decomposeItems: [
    {
      number: "01",
      title: "认出有用的视觉单元",
      body: "在海报测试里，模型分别返回了标题、副标题、三张设计卡片、页脚和装饰闪光。普通蒙版只会给出前景和背景两层。",
    },
    {
      number: "02",
      title: "补上被挡住的部分",
      body: "背景层会在被移走的物件后面补完。这样就能挪位置，但填上的区域是生成内容，要检查，不能当事实。",
    },
    {
      number: "03",
      title: "返回叠放顺序和位置",
      body: "每个透明图层带有叠放顺序和边界框。Berryon 用这些信息把可编辑图放到画布上；PSD 导出是可选的后期处理。",
    },
  ],
  testsEyebrow: "已发布测试",
  testsCountLabel: "组已发布测试",
  testsLayersLabel: "层有用图层",
  testsBodyBefore: "以下已发布测试跑在",
  testsBodyAfter:
    "上，把每张平图拆成重建背景和可编辑透明图层。腕表静物跑于 2026 年 10 月 22 日。相机工作台、神奈川冲浪里和阿波罗 11 号仍是 2026 年 8 月 14 日的测试。",
  limitsEyebrow: "限制",
  limitsTitle: "图层适合编辑，无法还原原文件。",
  limitsBody: `腕表静物：2026 年 10 月 22 日。相机工作台、神奈川冲浪里、阿波罗 11 号：2026 年 8 月 14 日。预览用 1K 模式，以及透明 PNG 的 WebP 副本。按生成层数计费，每层 ${PRICES.layerizePerLayer}。每次运行最多预留 ${PRICES.layerizeReserve}，没用完会退回。`,
  limits: [
    {
      title: "输出分辨率可能变化",
      body: "模型会归一化画布并裁切单个物件。重要图层可能需要更高质量再跑一次，或进行图片高清修复后才能交付。",
    },
    {
      title: "背景填充是生成的",
      body: "被主体挡住的像素在源图里本来就不存在。干净背景是合理的重建。",
    },
    {
      title: "有些输入会被拒绝",
      body: "我们打开安全检查的测试里，看起来普通的图也会遇到供应商校验失败。生产界面需要清楚的重试和退路。",
    },
    {
      title: "细部仍要检查",
      body: "发丝、玻璃、反光、小字、logo 和精确的产品边缘，用到成稿前都要看。",
    },
  ],
  sourcesEyebrow: "一手来源",
  sourcesTitle: "哪些是官方的，哪些是我们观察到的。",
  seedSourceTitle: "Seedream 5.0 Pro 官方模型页 ↗",
  seedSourceBody: "官方能力页，描述交互编辑和对图层分离的支持。",
  apimartSourceTitle: "Seedream Layerize 接口 ↗",
  apimartSourceBody: "APIMart schema、1 张底图加最多 16 张透明 PNG 图层，以及 API 价格。",
  faqEyebrow: "SEEDREAM LAYERIZE 常见问题",
  faqTitle: "拆图之前要问的问题",
  faqBody: "根据官方模型页、APIMart API 文档，以及我们发布的生产路由测试给出的短答。",
  faqChips: ["自动层数", "透明图层", "重建背景"],
  faqs: [
    {
      question: "什么是 Seedream 5.0 Pro Layerize？",
      answer:
        "它是字节 Seedream 5.0 Pro 的图层分离能力。APIMart API 模型 seedream-5-0-pro 接受一张完成图，返回重建背景，以及带透明度和位置信息的独立前景元素。",
    },
    {
      question: "Seedream 5.0 Pro 会返回多少层？",
      answer:
        "APIMart API 文档说明会返回 1 张底图和最多 16 张透明 PNG 图层。有用的图层数量随图片而变化。本页四组测试总数分别为 4、8、10、5 层，均包含重建背景。这些示例不保证其他图片的层数。",
    },
    {
      question: "这和抠图 / 背景移除是一回事吗？",
      answer:
        "不是。抠图通常返回一个主体蒙版。Layerize 可以把多个主体、场景区域、文字块、卡片、反光和重建背景拆成多个可编辑图层。",
    },
    {
      question: "API 会返回 PSD 吗？",
      answer:
        "核心输出是透明图层和它们的位置。把这些素材做成 PSD、画布对象或其他分层格式，是后续导出步骤。Berryon 会把返回的图层直接放到画布上。",
    },
    {
      question: "可以下载分开的图层吗？",
      answer: "可以。图层分离工具支持每层 PNG，或带图层清单的完整 ZIP。",
    },
    {
      question: "拆一次层要多少钱？",
      answer: `Seedream 按生成的每个图层收费 ${PRICES.layerizePerLayer}。每次运行最多预留 ${PRICES.layerizeReserve}，按生成层数计费。开始前，图层分离工具会显示价格。`,
    },
    {
      question: "即梦和 Seedream Layerize 是一回事吗？",
      answer:
        "不是。即梦是字节的消费级创作应用。本页讲 Seedream 5.0 Pro 的 Layerize，在 Berryon 画布上运行。Berryon 不是即梦国际版官网。",
    },
    {
      question: "每张图都能拆层吗？",
      answer:
        "不能。有些图会被供应商校验拒绝，或拆出没有用的结果。主体清楚、物件可分、图形分栏、边界强的图，通常好过含混或重度融合的构图。",
    },
  ],
  closeEyebrow: "按生成层数计费",
  closeTitle: "上传平图，直接编辑图层。",
  closeBody:
    "打开图层分离工具，并选用 Seedream 5.0 Pro Layerize。上传一张平图，再逐层下载透明 PNG，或保存完整 ZIP。",
  closeCta: "打开图层分离工具 →",
} as const;
