export const publicMessages = {
  canvasGuide: {
    useCase: "什么时候用",
    startingPoint: "从哪里开始",
    viewOriginal: "点击查看原图",
    completedCanvas: "完成后的画布",
    actualCanvas: "真实画布状态",
    operationRecord: "真实操作记录：",
    sections: "功能章节",
    imageTitle: "Berryon 实际功能证据",
  },
  header: {
    pricing: "升级计划",
    membershipComingSoon: "升级计划",
    imageTools: "图片工具",
    discord: "Discord",
    community: "社群",
    openMenu: "打开菜单",
  },
  footer: {
    description: "接入所有顶级 AI 模型，在同一块画布上生成、对比、打磨你的创意。",
    product: "产品",
    community: "社群",
    joinDiscord: "加入 Discord",
    joinCommunity: "加入内测社群",
    legal: "法律",
    copyright: "© {{year}} DUMBOTECH LTD。保留所有权利。",
  },
  pricingPage: {
    eyebrow: "方案与算力",
    modeLabel: "购买方式",
    title: "选择购买方式",
    description:
      "一次性购买永久算力即可开始创作，无需订阅。长期稳定创作时，也可选择订阅。两种方式可以同时使用。",
    tabs: {
      subscription: "订阅计划",
      credits: "购买算力",
    },
    subscriptionSection: {
      title: "订阅计划",
      description: "每月刷新算力，并解锁高级模型、并发和存储权益。",
      monthlyCredits: "每月 {{count}} 算力",
      storage: "{{count}} GB 工作区存储",
    },
    creditSection: {
      title: "算力包",
      description: "一次性购买，永久有效，适合补充余额或低频使用。",
      cta: "购买算力",
    },
    subscriptionCta: "升级计划",
    subscriptionSecondaryCta: "规划月度用量",
    creditsLabel: "{{count}} 算力",
    badges: {
      mostPopular: "最受欢迎",
      bonus: "额外赠送 {{percent}}%",
      earlyBird: "内测早鸟价 · 省 {{percent}}%",
    },
    creditPackExtras: {
      neverExpires: "永久有效",
      securePayment: "安全支付",
    },
    creditPackNames: {
      starter: "入门算力包",
      professional: "标准算力包",
      enterprise: "高阶算力包",
    },
    creditPackDescriptions: {
      starter: "更低门槛，适合第一次购买试用",
      professional: "适合稳定复购和日常创作",
      enterprise: "适合高频创作和更大批量使用",
    },
  },
  characterSheet: {
    eyebrow: "AI 角色设定表",
    title: "AI 角色设定表生成器",
    description: "上传已有角色，一次生成包含正面、侧面、背面、表情、服装细节和配色的统一设定表。",
    heroAlt: "动漫奇幻游侠角色设定表，包含转面、动作、装备、表情和配色",
    heroCaption: "把转面、表情、装备和配色放进同一张可复用的制作参考。",
    workspaceTitle: "建立一致的角色参考",
    workspaceDescription: "上传一张清晰角色图。预设提示词会固定身份、服装、配件和各视图比例。",
    runSettings: "GPT Image 2 · 4:5 · 1 张",
    uploadLabel: "角色参考图",
    uploadHint: "PNG、JPEG 或 WebP，最大 20 MB",
    replaceImage: "更换图片",
    presetLabel: "设定表格式",
    promptLabel: "生成说明",
    presets: {
      turnaround: {
        label: "多视图角色设定表",
        prompt:
          "严格使用上传图片中的角色作为参考，生成一张专业角色设定表：包含清晰的全身正面、四分之三侧面、侧面和背面视图，三组面部表情特写，以及紧凑的服装、材质和配色栏。所有面板只呈现同一个角色，使用中性影棚背景、均匀光线、清楚间距和一致尺度。每个视图都保持相同的五官、发型、身体比例、服装结构、配件与颜色。只使用 Front、3/4、Side、Back、Expressions、Details、Palette 等短标签。",
      },
    },
    generate: "生成角色设定表",
    generating: "生成中…",
    signInToGenerate: "登录后生成",
    signInNotice: "生成说明已保存。登录后请重新选择本地参考图。",
    queued: "角色设定表已进入队列。",
    running: "正在生成多视图和细节标注。",
    failed: "生成失败，请检查输入后重试。",
    resultReady: "角色设定表已完成",
    download: "下载图片",
    continueInCanvas: "在画布中继续",
    uploadUnsupported: "请使用 PNG、JPEG 或 WebP 图片。",
    uploadTooLarge: "参考图不能超过 20 MB。",
    uploadRequired: "请先添加角色参考图。",
    workflowTitle: "一张有用的设定表，只需要完成一件事：消除歧义",
    workflow: {
      reference: {
        title: "从一张清晰参考开始",
        body: "尽量让脸、轮廓、服装和关键配件都清楚可见。",
      },
      generate: {
        title: "一次生成完整设定表",
        body: "让所有视图出现在同一个请求里，模型才能共享身份与配色目标。",
      },
      review: {
        title: "逐格检查",
        body: "复用前检查五官、比例、服装缝线、配件、尺度、手部和配色。",
      },
    },
    faqTitle: "使用结果前",
    faq: {
      output: {
        question: "这个工具会生成什么？",
        answer: "一张结构化图片，包含正面、四分之三侧面、侧面、背面、表情特写，以及细节和配色栏。",
      },
      consistency: {
        question: "怎样让角色在不同视图中保持一致？",
        answer: "在说明里固定身份特征；如果五官、轮廓、服装结构、配件或配色发生漂移，就重新生成。",
      },
      production: {
        question: "结果能直接用于动画或 3D 吗？",
        answer: "它是视觉参考，不是严格测量的正交图。交付前仍需检查视图对齐和被遮挡的结构细节。",
      },
    },
  },
  photoToCartoon: {
    eyebrow: "照片转卡通",
    title: "AI 照片转卡通生成器",
    description: "上传人像，选择明确的视觉方向，在保留人物与构图辨识度的同时生成卡通版本。",
    heroAlt: "被重绘成精致 Q 版角色的人像",
    heroCaption: "在页面内选择 Q 版、复古漫画或手工黏土风格。",
    workspaceTitle: "把一张人像转成有意图的风格",
    workspaceDescription: "使用清晰源图，选择转换方向，并在生成前编辑准备好的说明。",
    runSettings: "GPT Image 2 · 4:5 · 1 张",
    uploadLabel: "源人像",
    uploadHint: "PNG、JPEG 或 WebP，最大 20 MB",
    presetLabel: "卡通方向",
    promptLabel: "生成说明",
    presets: {
      chibi: {
        label: "Q 版头像",
        prompt:
          "严格使用上传照片作为来源。把人物重绘成精致 Q 版头像：头部有意放大、身体紧凑、五官几何简化、眼神有表现力，使用干净粗轮廓、平面色块与清晰贴纸质感。保留人物身份特征、发型、表情、服装颜色和原始环境。可爱比例下仍保持成年身份。不要模仿具名角色或工作室，也不要生成写实结果。",
      },
      comic: {
        label: "复古漫画",
        prompt:
          "严格使用上传照片作为来源。把人物、姿势、服装和场景重绘成醒目的复古漫画画面：使用粗细变化的黑色墨线、棱角分明的阴影、Ben-Day 网点、丝网印刷质感、有限高对比配色和图形化面部结构。保留人物身份特征与原始构图，保持成年比例。不要添加对白框或文字，也不要生成写实结果。",
      },
      clay: {
        label: "手工黏土",
        prompt:
          "严格使用上传照片作为来源。把人物、姿势、服装和场景重建成手工黏土定格动画画面：使用哑光塑形黏土、可见指纹和塑形接缝、手工塑造的头发、压制纹理、微缩实体布景和略带不完美的实景光线。保留人物身份特征与原始构图，保持成年比例。不要模仿具名工作室，不要使用光滑塑料表面，也不要生成写实结果。",
      },
    },
    generate: "生成卡通图",
    generating: "生成中…",
    signInToGenerate: "登录后生成",
    signInNotice: "生成说明已保存。登录后请重新选择本地源图。",
    queued: "卡通图已进入队列。",
    running: "正在按所选风格重绘人像。",
    failed: "生成失败，请检查源图后重试。",
    resultReady: "卡通图已完成",
    download: "下载图片",
    continueInCanvas: "在画布中继续",
    uploadUnsupported: "请使用 PNG、JPEG 或 WebP 图片。",
    uploadTooLarge: "源图不能超过 20 MB。",
    uploadRequired: "请先添加源人像。",
    workflowTitle: "风格变化不应抹掉人物本身",
    workflow: {
      reference: {
        title: "使用清晰人像",
        body: "尽量让脸、发型、姿势和关键服装细节清楚可见。",
      },
      style: {
        title: "只选一个视觉方向",
        body: "Q 版、漫画和黏土使用不同的形状、纹理与光线规则，先从一个方向开始。",
      },
      review: {
        title: "检查身份与手部",
        body: "复用前检查五官特征、发型、姿势、服装颜色、手部和背景。",
      },
    },
    faqTitle: "使用结果前",
    faq: {
      output: {
        question: "可以直接在这个页面把照片转成卡通吗？",
        answer: "可以。上传源人像、选择方向、编辑准备好的说明，然后生成一张结果。",
      },
      identity: {
        question: "卡通结果会完全保留身份吗？",
        answer: "风格化可能改变面部比例和小细节。复用前请检查五官、发型、姿势和手部。",
      },
      rights: {
        question: "可以上传哪些照片？",
        answer: "请使用你拥有或获准转换的照片，避免使用权利不清楚的第三方图片。",
      },
    },
  },
  backgroundRemover: {
    eyebrow: "AI 背景移除",
    title: "AI 背景移除器",
    description: "上传一张图片，用 AI 移除背景，检查复杂边缘，再把抠图结果带入 Berryon 画布。",
    heroAlt: "透明背景上的商品瓶抠图",
    heroCaption: "干净抠图会保留商品边缘与标签，方便继续用于新布局。",
    workspaceTitle: "生成一张可复用抠图",
    workspaceDescription: "选择主体清晰的源图。AI 会分离前景，并返回透明背景结果。",
    runSettings: "AI 背景移除 · 1 张",
    uploadLabel: "源图片",
    uploadHint: "PNG、JPEG 或 WebP，最大 20 MB",
    run: "移除背景",
    runningAction: "正在移除背景…",
    signInToRun: "登录后移除",
    signInNotice: "请登录，然后重新选择本地源图。",
    queued: "背景移除任务已进入队列。",
    running: "正在从背景中分离主体。",
    failed: "背景移除失败，请检查源图后重试。",
    resultReady: "抠图已完成",
    download: "下载图片",
    continueInCanvas: "在画布中继续",
    uploadUnsupported: "请使用 PNG、JPEG 或 WebP 图片。",
    uploadTooLarge: "源图不能超过 20 MB。",
    uploadRequired: "请先添加源图。",
    workflowTitle: "好的抠图经得起放大检查边缘",
    workflow: {
      upload: {
        title: "上传主体清晰的源图",
        body: "选择前景主体清楚、没有被大幅裁切的图片。",
      },
      remove: {
        title: "运行一次背景移除",
        body: "Berryon 会分离主体并生成透明背景结果。",
      },
      review: {
        title: "检查复杂边界",
        body: "重点检查头发、毛发、玻璃、细带、柔和阴影和低对比边缘。",
      },
    },
    faqTitle: "使用抠图前",
    faq: {
      files: {
        question: "可以使用哪些文件？",
        answer: "使用一张最大 20 MB 的 JPG、PNG 或 WebP，并确保你拥有或获准编辑。",
      },
      credits: {
        question: "背景移除需要账户或算力吗？",
        answer: "需要。本地预览免费，但运行 AI 背景移除需要登录并消耗 Berryon 算力。",
      },
      transparent: {
        question: "结果会有透明背景吗？",
        answer: "工具会返回适合透明背景工作流的独立主体。请在浅色和深色背景上分别检查。",
      },
      edges: {
        question: "哪些边缘最难处理？",
        answer: "头发、毛发、玻璃、烟雾、细带、辐条、阴影和低对比边界可能仍需手工清理。",
      },
      next: {
        question: "移除背景后可以做什么？",
        answer: "把结果带入 Berryon 画布，继续排版、对比、调整尺寸或编辑。",
      },
    },
  },
  imageUpscaler: {
    eyebrow: "图片高清修复",
    title: "图片高清修复",
    description:
      "上传已经选定的图片，用 AI 增强，检查推断细节，再把更清晰的结果带入 Berryon 画布。",
    heroAlt: "图片高清修复后更清晰的商品图片",
    heroCaption: "高清修复应该提升可用细节，而不只是增加文件尺寸。",
    workspaceTitle: "增强真正值得保留的图片",
    workspaceDescription:
      "先选择最好的源图。Berryon 会生成 2 倍图片高清修复结果，便于检查与大尺寸导出。",
    runSettings: "图片高清修复 · 2 倍 · 1 张",
    uploadLabel: "源图片",
    uploadHint: "PNG、JPEG 或 WebP，最大 20 MB",
    run: "开始修复",
    runningAction: "正在进行图片高清修复…",
    signInToRun: "登录后开始修复",
    signInNotice: "请登录，然后重新选择本地源图。",
    queued: "图片高清修复任务已进入队列。",
    running: "正在增强边缘、纹理和分辨率。",
    failed: "图片高清修复失败，请检查源图后重试。",
    resultReady: "图片高清修复已完成",
    download: "下载图片",
    continueInCanvas: "在画布中继续",
    uploadUnsupported: "请使用 PNG、JPEG 或 WebP 图片。",
    uploadTooLarge: "源图不能超过 20 MB。",
    uploadRequired: "请先添加要高清修复的源图。",
    workflowTitle: "只有细节经得起检查，更大尺寸才有意义",
    workflow: {
      upload: {
        title: "上传已经选定的图片",
        body: "先挑出最强候选，不必为每一张草稿都消耗算力。",
      },
      enhance: {
        title: "运行 AI 增强",
        body: "Berryon 会生成一张 2 倍结果，并推断边缘与纹理细节。",
      },
      review: {
        title: "按原尺寸对比",
        body: "导出前检查人脸、标签、小字、商品边缘和重复纹理。",
      },
    },
    faqTitle: "使用高清修复结果前",
    faq: {
      run: {
        question: "可以直接在这个页面进行图片高清修复吗？",
        answer: "可以。上传一张图片、登录并运行图片高清修复任务，然后可在完整画布中继续。",
      },
      resizer: {
        question: "这和浏览器缩放一样吗？",
        answer:
          "不一样。浏览器缩放只改变像素尺寸；图片高清修复会推断细节、消耗算力，也需要认真检查。",
      },
    },
  },
  watermarkRemover: {
    eyebrow: "自有图片清理",
    title: "校样章、角落标识与 PREVIEW 平铺",
    description:
      "用在你拥有或可以编辑的球鞋商品图、旅行照片和桌面渲染上。被挡住的像素会补上，商品标签、签名和版权行会留下来。",
    heroAlt: "去掉红色 PROOF 校样章后的球鞋商品图",
    heroCaption: "校样章、角落标识和平铺的 PREVIEW，从你有权编辑的画面上去掉。",
    workspaceTitle: "清理获准编辑的图片，不重新设计原图",
    workspaceDescription:
      "上传一张你拥有或获准编辑的图片。Berryon 会自动查找可移除的审核覆盖层，只重建被遮挡区域。",
    runSettings: "GPT Image 2 · 源图比例 · 1 张",
    uploadLabel: "自有源图片",
    uploadHint: "PNG、JPEG 或 WebP，最大 20 MB",
    automaticDescription:
      "检测是自动的。Berryon 会处理临时斜向覆盖层、AI 生成角标、校样标记和草稿印章，同时保留创作者签名、版权声明、图库水印、商品标签和有意添加的文字。",
    generate: "清理获准移除的水印",
    generating: "正在清理图片…",
    signInToGenerate: "登录后清理",
    signInNotice: "请登录，然后重新选择本地源图。",
    queued: "图片清理任务已进入队列。",
    running: "正在检测覆盖层并重建被遮挡像素。",
    failed: "清理失败，请检查源图后重试。",
    resultReady: "清理结果已完成",
    download: "下载图片",
    continueInCanvas: "在画布中继续",
    uploadUnsupported: "请使用 PNG、JPEG 或 WebP 图片。",
    uploadTooLarge: "源图不能超过 20 MB。",
    uploadRequired: "请先添加你拥有的源图。",
    workflowTitle: "移除临时标记，保留真正的图片内容",
    workflow: {
      upload: {
        title: "上传获准编辑的源图",
        body: "使用你自己的图片、已授权素材、内部截图或你有权编辑的生成结果。",
      },
      detect: {
        title: "检测可移除覆盖层",
        body: "Berryon 会识别内部审核文字、AI 角标、校样标记和临时标签。",
      },
      review: {
        title: "检查重建像素",
        body: "重点检查界面文字、图表线、角落、商品标签、阴影和重复纹理。",
      },
    },
    faqTitle: "负责任地使用",
    faq: {
      owned: {
        question: "可以去掉哪些标记？",
        answer: "你拥有或有权编辑的图片上的校样章、角落标识、时间戳，以及平铺的 PREVIEW 字样。",
      },
      protected: {
        question: "可以移除图库或创作者水印吗？",
        answer: "不可以。请勿移除第三方图片的权利声明、图库水印、创作者签名或版权标记。",
      },
    },
  },
  clumsyScribble: {
    eyebrow: "笨拙涂鸦工具",
    title: "笨拙涂鸦生成器",
    description:
      "上传一张照片，把它重绘成故意很差的 MS Paint 风格涂鸦：抖动鼠标线条、尴尬相似度、粗糙形状，以及刚好能让结果好笑的结构。",
    heroAlt: "被重绘成笨拙鼠标涂鸦的一对正式着装情侣",
    heroCaption: "保留主体辨识度，再让执行有意显得笨拙。",
    workspaceTitle: "生成第一张笨拙涂鸦",
    workspaceDescription:
      "上传一张清晰照片。Berryon 会直接应用固定的笨拙涂鸦方向，无需调整提示词。",
    runSettings: "GPT Image 2 · 1:1 · 1 张",
    uploadLabel: "源图片",
    uploadHint: "PNG、JPEG 或 WebP，最大 20 MB",
    automaticDescription:
      "重绘会使用抖动鼠标线条、粗糙平涂、尴尬比例和老式绘图软件质感，同时保留大概相似度。",
    generate: "生成笨拙涂鸦",
    generating: "正在笨拙地画…",
    signInToGenerate: "登录后生成",
    signInNotice: "登录后请重新选择本地源图片。",
    queued: "笨拙涂鸦已进入队列。",
    running: "正在用故意尴尬的线条重绘源图。",
    failed: "涂鸦生成失败，请检查源图后重试。",
    resultReady: "笨拙涂鸦已完成",
    download: "下载图片",
    continueInCanvas: "在画布中继续",
    uploadUnsupported: "请使用 PNG、JPEG 或 WebP 图片。",
    uploadTooLarge: "源图片不能超过 20 MB。",
    uploadRequired: "请先添加源图片。",
    beforeLabel: "原图",
    afterLabel: "涂鸦",
    comparisonLabel: "对比源图片与笨拙涂鸦结果",
    examplesTitle: "最好的笨拙涂鸦仍然有方向",
    examplesDescription:
      "源图仍可识别，笔触显得原始，结果避免精致插画感。品味差是重点，但仍然需要控制。",
    examples: {
      couple: {
        title: "鼠标手绘重绘",
        body: "情侣仍可识别，但人体、头发和服装都变得像笨拙鼠标画。",
      },
      objects: {
        title: "尴尬商品物件",
        body: "摇晃透视、不均匀鞋带、粗糙填色和变形边缘让重绘显得明显业余。",
      },
      plant: {
        title: "笨拙物体重绘",
        body: "植物仍可认出，但花盆、叶片和桌面线条都故意粗糙跑偏。",
      },
    },
    workflowTitle: "有意把它做丑",
    workflow: {
      upload: {
        title: "上传清晰源图",
        body: "选择主体轮廓容易识别的照片。",
      },
      redraw: {
        title: "应用固定涂鸦方向",
        body: "准备好的风格会要求笨拙鼠标绘制，同时保留粗略相似度。",
      },
      review: {
        title: "让笑点仍可识别",
        body: "确认主体仍看得懂，结果是故意粗糙，而不是损坏。",
      },
    },
    faqTitle: "关于笨拙涂鸦",
    faq: {
      definition: {
        question: "什么是 clumsy scribble / 笨拙涂鸦？",
        answer: "它是一种故意笨拙的重绘：主体仍能认出，但线条、填色、比例和鼠标绘制感都显得业余。",
      },
      trend: {
        question: "这就是 GPT Image 的 MS Paint 涂鸦提示词吗？",
        answer: "方向一致：上传源图，要求模型做笨拙的 MS Paint 风格重绘，让结果好笑而不是精致。",
      },
      subjects: {
        question: "头像、宠物、商品照片都能用吗？",
        answer: "可以。清晰的人像、宠物、简单物品和商品图都适合，只要轮廓容易识别。",
      },
      filter: {
        question: "它和普通涂鸦滤镜有什么区别？",
        answer:
          "普通滤镜经常追求干净线稿。这个方向追求故意跑偏的比例、抖动轮廓、平涂色块和尴尬相似度。",
      },
      rights: {
        question: "可以上传哪些图片？",
        answer: "请使用你拥有或获准转换的图片，避免使用权利不清楚的第三方图片。",
      },
    },
  },
  cutPaperCollage: {
    eyebrow: "剪纸拼贴",
    title: "AI 剪纸拼贴生成器",
    description: "上传一张照片，把它简化成少量可辨识形状、柔和纸张色彩、干刷纹理和大面积留白。",
    heroAlt: "被转换成稀疏极简剪纸拼贴的人像",
    heroCaption: "少量视觉锚点保留主体，大部分次要细节被有意舍弃。",
    workspaceTitle: "把一张照片变成稀疏纸张构图",
    workspaceDescription:
      "使用主体明确的源图。Berryon 会识别关键锚点，并用克制的纸张与干刷形状重新构建。",
    runSettings: "GPT Image 2 · 4:5 · 1 张",
    uploadLabel: "源照片",
    uploadHint: "PNG、JPEG 或 WebP，最大 20 MB",
    automaticDescription:
      "拼贴方向被刻意固定：大约五到九个主要纸张形状、来自源图的克制配色、不完美边缘、轻微印刷颗粒，以及大量温暖留白。",
    generate: "生成剪纸拼贴",
    generating: "正在构建拼贴…",
    signInToGenerate: "登录后生成",
    signInNotice: "请登录，然后重新选择本地源照片。",
    queued: "剪纸拼贴已进入队列。",
    running: "正在把源图简化成关键形状。",
    failed: "拼贴生成失败，请检查源图后重试。",
    resultReady: "剪纸拼贴已完成",
    download: "下载图片",
    continueInCanvas: "在画布中继续",
    uploadUnsupported: "请使用 PNG、JPEG 或 WebP 图片。",
    uploadTooLarge: "源图不能超过 20 MB。",
    uploadRequired: "请先添加源照片。",
    workflowTitle: "简化之后仍保留什么，决定了作品是否可辨认",
    workflow: {
      upload: {
        title: "选择一个明确主体",
        body: "人像、宠物、建筑、风景和静物都可以，前提是轮廓能被快速识别。",
      },
      reduce: {
        title: "只保留关键锚点",
        body: "Berryon 会移除次要景物，重建少量重要形状和色彩关系。",
      },
      review: {
        title: "检查第一眼辨识度",
        body: "结果应在不恢复照片碎片和杂乱细节的情况下保持可辨认。",
      },
    },
    faqTitle: "使用拼贴前",
    faq: {
      process: {
        question: "剪纸拼贴生成器如何工作？",
        answer: "它会识别少量关键锚点，移除次要景物，再用稀疏纸张和干刷形状重建主体。",
      },
      photos: {
        question: "什么照片效果最好？",
        answer: "使用主体明确、轮廓易读的人像、风景、宠物、建筑或静物照片。",
      },
      difference: {
        question: "这是普通照片拼贴工具吗？",
        answer: "不是。它把一张照片转换成极简解构纸张作品，而不是把多张照片排成网格。",
      },
      detail: {
        question: "结果会保留所有细节吗？",
        answer: "不会。这个风格会刻意移除大部分细节，只保留少量可辨识形状、颜色和空间关系。",
      },
      rights: {
        question: "可以使用自己的照片吗？",
        answer: "可以。请上传你拥有或获准编辑的图片。生成需要登录并消耗 Berryon 算力。",
      },
    },
  },
  logoGenerator: {
    eyebrow: "AI Logo 生成",
    title: "AI Logo 生成器",
    description:
      "选择实际需要的 Logo 类型，填写清晰品牌 brief，生成一版概念，再做矢量清理和商标审查。",
    heroAlt: "模块化几何标志与字标方向",
    heroCaption: "聚焦的概念会把一个易记标志与可读的实用组合放在一起。",
    workspaceTitle: "从真实品牌 brief 开始",
    workspaceDescription:
      "选择需要的标志类型，并描述品牌名、受众、气质、配色方向、约束，以及 Logo 将出现在哪里。",
    briefTitle: "什么样的 brief 更有用",
    briefDescription:
      "写明品牌名和品类、目标受众、期望气质、希望探索或避开的颜色与符号，以及 Logo 必须适用的场景。",
    runSettings: "GPT Image 2 · 1:1 · 1 版概念",
    presetLabel: "Logo 类型",
    promptLabel: "品牌 brief",
    defaultPrompt: "",
    presets: {
      geometric: { label: "极简几何" },
      lettermark: { label: "字母标" },
      wordmark: { label: "字标" },
      appIcon: { label: "App 图标" },
      badge: { label: "徽章标志" },
    },
    generate: "生成 Logo 概念",
    generating: "正在生成概念…",
    signInToGenerate: "登录后生成",
    signInNotice: "品牌 brief 已保存，请登录后继续。",
    queued: "Logo 概念已进入队列。",
    running: "正在生成所选 Logo 方向。",
    failed: "Logo 生成失败，请检查 brief 后重试。",
    resultReady: "Logo 概念已完成",
    download: "下载图片",
    continueInCanvas: "在画布中继续",
    uploadUnsupported: "请使用支持的图片。",
    uploadTooLarge: "图片过大。",
    uploadRequired: "不需要源图片。",
    workflowTitle: "有用的第一版 Logo 是方向，不是完整品牌身份",
    workflow: {
      brief: {
        title: "写清约束",
        body: "说明准确名称、受众、气质、配色方向、要避开的符号和必须适用的场景。",
      },
      direction: {
        title: "只选一种 Logo 类型",
        body: "从几何标志、字母标、字标、App 图标或克制徽章中选择一个方向。",
      },
      review: {
        title: "采用前先测试",
        body: "检查原创性、小尺寸可读性、单色表现、矢量结构与商标风险。",
      },
    },
    faqTitle: "使用概念前",
    faq: {
      generate: {
        question: "可以直接在这个页面生成 Logo 吗？",
        answer: "可以。选择 Logo 类型、填写品牌 brief、登录并生成一版概念，然后可进入完整画布。",
      },
      trademark: {
        question: "生成的 Logo 是最终商标作品吗？",
        answer: "不是。请把它视为概念图；发布前要检查原创性、重建最终矢量，并完成商标审查。",
      },
    },
  },
  notFound: {
    title: "你访问的页面不存在。",
    description: "它可能已被移动或删除。",
  },
} as const;
