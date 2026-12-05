export type GuideImage = {
  src: `/guides/canvas/${string}`;
  srcSet?: string;
  sizes?: string;
  alt: string;
  caption: string;
  width: number;
  height: number;
};

export type CanvasGuideStep = {
  number: string;
  eyebrow: string;
  title: string;
  description: string;
  callout: string;
  image: GuideImage;
};

export type CanvasGuideEvidence = {
  input: GuideImage;
  productState: GuideImage;
  outputs: readonly GuideImage[];
  steps?: readonly CanvasGuideStep[];
  operationSummary: string;
  modelLabel: string;
  taskIds: readonly string[];
  producedAt: string;
  reviewedAt: string;
  reviewedBy: string;
};

export const REQUIRED_CANVAS_GUIDE_SECTION_IDS = [
  "generate",
  "remix",
  "remove-background",
  "reframe",
  "split-layers",
] as const;

export type CanvasGuideSectionId = (typeof REQUIRED_CANVAS_GUIDE_SECTION_IDS)[number];

export type CanvasGuideSection = {
  id: CanvasGuideSectionId;
  number: string;
  eyebrow: string;
  title: string;
  lead: string;
  useCase: string;
  location: string;
  beta?: boolean;
  evidence: CanvasGuideEvidence;
};

export type CanvasGuide = {
  meta: {
    title: string;
    description: string;
    canonicalPath: string;
    socialImage: `/guides/canvas/${string}`;
  };
  hero: {
    eyebrow: string;
    title: string;
    lead: string;
    primaryImage: GuideImage;
  };
  sections: readonly CanvasGuideSection[];
  cta: {
    eyebrow: string;
    title: string;
    label: string;
  };
};

const reviewedAt = "2026-07-19T13:50:00.000Z";
const reviewedBy = "Codex visual QA";

export const canvasGuide = {
  meta: {
    title: "把一个想法，在画布上做完整｜Berryon 功能指南",
    description:
      "Berryon AI 创意画布完整工作流指南：以同一套 Aurel 精华项目真实演示多模型生成对比、Remix 改图、一键去背景、Reframe 扩图与图层拆分。",
    canonicalPath: "/guides/canvas",
    socialImage: "/guides/canvas/social.webp",
  },
  hero: {
    eyebrow: "Berryon · 画布功能指南",
    title: "一张图，不只生成一次。",
    lead: "我们用一个真实项目，把构思、变化和交付留在同一张画布上。下面每一步，都来自 Berryon 的实际操作与输出。",
    primaryImage: {
      src: "/guides/canvas/reframe-output.webp",
      alt: "Aurel 精华的横版月光广告成片",
      caption: "从一张方形素材，延展出的 3:2 广告构图",
      width: 1536,
      height: 1024,
    },
  },
  sections: [
    {
      id: "generate",
      number: "01",
      eyebrow: "Generate & compare",
      title: "先看方向，再做决定。",
      lead: "同一瓶 Aurel 精华，在一张画布上同时探索三种视觉方向：明亮植物感、暗调杂志感与暖色电商感。",
      useCase: "适合还没有定下视觉方向时，快速把多个想法摆在一起比较。",
      location: "从首页描述想法，或在画布中添加图片生成卡片。",
      evidence: {
        input: {
          src: "/guides/canvas/aurel-source.webp",
          alt: "Aurel Leaf Serum 的原始产品素材",
          caption: "输入 · Aurel 产品素材",
          width: 1024,
          height: 1024,
        },
        productState: {
          src: "/guides/canvas/generate-canvas.webp",
          srcSet:
            "/guides/canvas/generate-canvas-1440.webp 1440w, /guides/canvas/generate-canvas-2560.webp 2560w",
          sizes:
            "(min-width: 1536px) 1408px, (min-width: 768px) calc(100vw - 4rem), calc(100vw - 2rem)",
          alt: "Berryon 画布上并排展示三组真实生成结果",
          caption: "画布状态 · 三个方向同时留在画布上",
          width: 3200,
          height: 2000,
        },
        outputs: [
          {
            src: "/guides/canvas/generate-direction-01.webp",
            alt: "石灰岩与橄榄叶布景中的 Aurel 精华",
            caption: "方向一 · 明亮植物感",
            width: 1024,
            height: 1024,
          },
          {
            src: "/guides/canvas/generate-direction-02.webp",
            alt: "苔藓与窄光布景中的 Aurel 精华",
            caption: "方向二 · 暗调杂志感",
            width: 1024,
            height: 1024,
          },
          {
            src: "/guides/canvas/generate-direction-03.webp",
            alt: "暖陶土与柑橘布景中的 Aurel 精华",
            caption: "方向三 · 暖色电商感",
            width: 1024,
            height: 1024,
          },
        ],
        operationSummary: "同一参考图，分别提交三次 GPT-Image-2 生成，并在画布中并排比较。",
        modelLabel: "GPT-Image-2",
        taskIds: [
          "a556b0a8-8078-4887-85f7-75b6bbbbe11b",
          "fc24e5d0-5400-453f-a458-bff85982d713",
          "31e3db40-2049-4060-9c06-bc2309229714",
        ],
        producedAt: "2026-07-19T13:24:10.280Z",
        reviewedAt,
        reviewedBy,
      },
    },
    {
      id: "remix",
      number: "02",
      eyebrow: "Remix",
      title: "不从头来，沿着好作品继续走。",
      lead: "选中已经生成的作品，Remix 会继承原任务与参考图。我们保留产品与构图，把整组视觉转向蓝色月光。",
      useCase: "适合一个方向已经成立，只想继续换氛围、材质或艺术方向。",
      location: "选中生成作品，在浮动工具栏点击 Remix。",
      evidence: {
        input: {
          src: "/guides/canvas/remix-input.webp",
          alt: "Remix 前的明亮植物感 Aurel 广告",
          caption: "输入 · 已经成立的生成方向",
          width: 1024,
          height: 1024,
        },
        productState: {
          src: "/guides/canvas/remix-canvas.webp",
          alt: "Berryon 画布上保留原作品并生成月光版本",
          caption: "画布状态 · 原作与 Remix 结果并排",
          width: 3200,
          height: 2000,
        },
        outputs: [
          {
            src: "/guides/canvas/remix-output.webp",
            alt: "蓝色月光水面中的 Aurel 精华 Remix 成片",
            caption: "输出 · 月光编辑方向",
            width: 1024,
            height: 1024,
          },
        ],
        steps: [
          {
            number: "01",
            eyebrow: "找到入口",
            title: "选中作品，点击顶部的 Remix。",
            description: "选中一张已经生成完成的图片后，Remix 会出现在画布顶部的浮动工具栏里。",
            callout: "入口 · Remix",
            image: {
              src: "/guides/canvas/remix-entry.webp",
              alt: "选中 Aurel 月光作品后，顶部浮动工具栏显示 Remix 按钮",
              caption: "选中作品后，先在顶部浮动工具栏找到 Remix",
              width: 1280,
              height: 720,
            },
          },
          {
            number: "02",
            eyebrow: "进入模式",
            title: "确认已经进入「Remix 原任务」。",
            description: "打开后会看到继承的参考图、原提示词和模型设置，再输入这一次想改变的方向。",
            callout: "展开状态 · Remix 原任务",
            image: {
              src: "/guides/canvas/remix-active.webp",
              alt: "Remix 原任务打开后展示继承参考图、提示词与生成按钮",
              caption: "Remix 打开后的真实输入状态",
              width: 1280,
              height: 720,
            },
          },
          {
            number: "03",
            eyebrow: "查看结果",
            title: "提交变化，再把新方向留在画布上。",
            description: "这次保留产品与主体关系，把原来的明亮植物感转向蓝色月光编辑风格。",
            callout: "结果 · 月光编辑方向",
            image: {
              src: "/guides/canvas/remix-output.webp",
              alt: "蓝色月光水面中的 Aurel 精华 Remix 成片",
              caption: "Remix 输出 · 月光编辑方向",
              width: 1024,
              height: 1024,
            },
          },
        ],
        operationSummary: "从已完成的 GPT-Image-2 任务进入 Remix，继承参考图并提交新的艺术方向。",
        modelLabel: "GPT-Image-2",
        taskIds: ["9c7578ae-3da3-45c5-9dc7-b1d5acf05103"],
        producedAt: "2026-07-19T13:29:52.536Z",
        reviewedAt,
        reviewedBy,
      },
    },
    {
      id: "remove-background",
      number: "03",
      eyebrow: "Remove background",
      title: "把成片，变成交付素材。",
      lead: "去除背景不是去掉边框。它会把主体从画面里提取出来，保留透明通道，方便继续做商品页、海报或版式。",
      useCase: "适合把已生成的完整场景，转成可叠加到其他设计里的透明素材。",
      location: "选中图片，在顶部浮动工具栏点击「移除背景」。",
      evidence: {
        input: {
          src: "/guides/canvas/background-input.webp",
          alt: "去背景前的蓝色月光 Aurel 广告",
          caption: "输入 · 完整场景",
          width: 1024,
          height: 1024,
        },
        productState: {
          src: "/guides/canvas/background-canvas.webp",
          alt: "Berryon 画布上的去背景任务与透明结果",
          caption: "画布状态 · 原图与透明主体并存",
          width: 3200,
          height: 2000,
        },
        outputs: [
          {
            src: "/guides/canvas/background-output.webp",
            alt: "背景已去除的 Aurel 精华透明素材",
            caption: "输出 · 带透明通道的主体",
            width: 1024,
            height: 1024,
          },
        ],
        steps: [
          {
            number: "01",
            eyebrow: "找到入口",
            title: "选中成片，点击「移除背景」。",
            description: "入口就在图片被选中后出现的顶部浮动工具栏中，不需要离开画布。",
            callout: "入口 · 移除背景",
            image: {
              src: "/guides/canvas/remove-background-entry.webp",
              alt: "选中 Aurel 月光成片后，顶部浮动工具栏显示移除背景按钮",
              caption: "选中图片后，在顶部浮动工具栏找到移除背景",
              width: 1280,
              height: 720,
            },
          },
          {
            number: "02",
            eyebrow: "查看结果",
            title: "得到带透明通道的主体。",
            description: "处理完成后，新素材会回到画布；原图仍然保留，方便直接对照和继续排版。",
            callout: "结果 · 透明主体",
            image: {
              src: "/guides/canvas/background-output.webp",
              alt: "背景已去除的 Aurel 精华透明素材",
              caption: "移除背景输出 · 带透明通道的主体",
              width: 1024,
              height: 1024,
            },
          },
        ],
        operationSummary: "从 Remix 成片直接提交 BRIA RMBG 2.0 去背景任务，并验证输出透明通道。",
        modelLabel: "BRIA RMBG 2.0",
        taskIds: ["a178686c-e1c3-41da-8ab5-14ef1ed956a5"],
        producedAt: "2026-07-19T13:34:49.691Z",
        reviewedAt,
        reviewedBy,
      },
    },
    {
      id: "reframe",
      number: "04",
      eyebrow: "Reframe",
      title: "构图不够宽，就把画面向外长。",
      lead: "我们把方形月光广告扩展到 3:2。Berryon 保留中央产品，并为左右空间补出连续的水面、光线与环境。",
      useCase: "适合把一张已经满意的主视觉，适配横幅、封面和不同渠道比例。",
      location: "选中图片，在顶部浮动工具栏点击「扩图」，然后选择目标比例。",
      evidence: {
        input: {
          src: "/guides/canvas/reframe-input.webp",
          alt: "Reframe 前的方形月光 Aurel 广告",
          caption: "输入 · 1:1 方形成片",
          width: 1024,
          height: 1024,
        },
        productState: {
          src: "/guides/canvas/reframe-canvas.webp",
          alt: "Berryon 画布上分开放置的方图与 3:2 Expand 结果",
          caption: "画布状态 · 方图与横版结果互不遮挡",
          width: 3200,
          height: 2000,
        },
        outputs: [
          {
            src: "/guides/canvas/reframe-output.webp",
            alt: "扩展为 3:2 的 Aurel 月光广告",
            caption: "输出 · 3:2 横版构图",
            width: 1536,
            height: 1024,
          },
        ],
        steps: [
          {
            number: "01",
            eyebrow: "找到入口",
            title: "选中成片，点击顶部的「扩图」。",
            description:
              "Reframe 在产品里对应「扩图」入口，它与裁剪不同，会为画面之外补出新的内容。",
            callout: "入口 · 扩图",
            image: {
              src: "/guides/canvas/reframe-entry.webp",
              alt: "选中 Aurel 月光成片后，顶部浮动工具栏显示扩图按钮",
              caption: "选中图片后，在顶部浮动工具栏找到扩图",
              width: 1280,
              height: 720,
            },
          },
          {
            number: "02",
            eyebrow: "选择构图",
            title: "在面板里选择缩放、预设和目标比例。",
            description:
              "比例按钮会直接预览新的画布边界；这里可以从原始比例切换到 1:1、3:2、16:9 等构图。",
            callout: "选项 · 比例与预设",
            image: {
              src: "/guides/canvas/reframe-options.webp",
              alt: "Berryon 扩图面板展示缩放比例、预设和多个目标比例选项",
              caption: "扩图打开后的真实比例选择面板",
              width: 1280,
              height: 720,
            },
          },
          {
            number: "03",
            eyebrow: "查看结果",
            title: "生成更宽的画面，而不是拉伸原图。",
            description:
              "中央产品保持不变，左右延展出连续的水面、月光与环境，得到可以直接用于横幅的 3:2 构图。",
            callout: "结果 · 3:2 横版构图",
            image: {
              src: "/guides/canvas/reframe-output.webp",
              alt: "扩展为 3:2 的 Aurel 月光广告",
              caption: "扩图输出 · 3:2 横版构图",
              width: 1536,
              height: 1024,
            },
          },
        ],
        operationSummary: "从方形 Remix 成片选择 3:2 比例，并提交 Flux 2 Pro Outpaint。",
        modelLabel: "Flux 2 Pro Outpaint",
        taskIds: ["8ebdc49b-6c2a-455e-9767-194003f41992"],
        producedAt: "2026-07-19T13:43:10.023Z",
        reviewedAt,
        reviewedBy,
      },
    },
    {
      id: "split-layers",
      number: "05",
      eyebrow: "Split Layers",
      title: "先拆开，才有机会单独调整。",
      lead: "分图层会尝试把一张完成图拆成可移动的图层。它仍是 Beta：拆分边缘与图层语义还会继续改进，但已经能帮助你开始局部重组。",
      useCase: "适合需要把产品、光影或背景分开摆放，再继续实验版式的场景。",
      location: "选中图片，在顶部浮动工具栏点击「拆分图层」。",
      beta: true,
      evidence: {
        input: {
          src: "/guides/canvas/layers-input.webp",
          alt: "分图层前的 3:2 Aurel 广告",
          caption: "输入 · 完整横版成片",
          width: 1536,
          height: 1024,
        },
        productState: {
          src: "/guides/canvas/layers-canvas.webp",
          alt: "Berryon 画布上的 Split Layers 任务结果",
          caption: "画布状态 · 图层已经回到画布",
          width: 3200,
          height: 2000,
        },
        outputs: [
          {
            src: "/guides/canvas/layers-output.webp",
            alt: "在画布中被移开以展示独立内容的 Aurel 图层",
            caption: "输出 · 可独立移动的拆分图层",
            width: 1440,
            height: 1000,
          },
        ],
        steps: [
          {
            number: "01",
            eyebrow: "找到入口",
            title: "选中成片，点击「拆分图层」。",
            description: "入口同样位于顶部浮动工具栏。建议先从主体明确、前后景关系清楚的成片开始。",
            callout: "入口 · 拆分图层",
            image: {
              src: "/guides/canvas/split-layers-entry.webp",
              alt: "选中横版 Aurel 成片后，顶部浮动工具栏显示拆分图层按钮",
              caption: "选中图片后，在顶部浮动工具栏找到拆分图层",
              width: 1280,
              height: 720,
            },
          },
          {
            number: "02",
            eyebrow: "查看结果",
            title: "把返回的图层移开，确认它们可以单独调整。",
            description:
              "处理完成后，背景、产品与局部元素会作为独立内容回到画布，可以继续移动和重组。",
            callout: "结果 · 可独立移动的图层",
            image: {
              src: "/guides/canvas/layers-output.webp",
              alt: "在画布中被移开以展示独立内容的 Aurel 图层",
              caption: "拆分图层输出 · 可独立移动的内容",
              width: 1440,
              height: 1000,
            },
          },
        ],
        operationSummary:
          "对横版 Reframe 成片提交 Qwen Image Layered，并在画布中移动返回图层验证独立性。",
        modelLabel: "Qwen Image Layered",
        taskIds: ["6beeba42-4090-458a-b8d6-1289cdc2a6c8"],
        producedAt: "2026-07-19T13:45:57.053Z",
        reviewedAt,
        reviewedBy,
      },
    },
  ] satisfies readonly CanvasGuideSection[],
  cta: {
    eyebrow: "现在轮到你的画布",
    title: "从一张素材开始，沿着作品继续走。",
    label: "打开 Berryon 画布",
  },
} as const satisfies CanvasGuide;
