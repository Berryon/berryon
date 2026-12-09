import type { ChangelogStory } from "../changelog-story";

const assetRoot = "/changelog/v0-24-0";

export const meta = {
  version: "v0.24.0",
  date: "2026-07-14",
  title: "Midjourney and Seedream 5.0 Pro arrive on the canvas",
  titleZh: "Midjourney 与 Seedream 5.0 Pro 现已加入画布",
};

export const body = `
Two distinct image workflows are now available in Berryon. Midjourney brings 8.2, 8.1, and 7 into text-to-image and image-to-image creation, while Seedream 5.0 Pro lets you point to or frame a specific part of an image before describing the edit.

The controls stay close to the canvas: choose the model and supported Midjourney modes when generating, or open annotation editing on an existing image to make a targeted Seedream change.
`;

export const bodyZh = `
Berryon 现在新增了两条不同的图像工作流。Midjourney 8.2、8.1 和 7 已可用于文生图与图生图；Seedream 5.0 Pro 则允许你先点选或框选图片中的目标，再描述想要的修改。

这些控制都留在画布附近：生成时选择模型和 Midjourney 支持的模式，或在已有图片上打开标注编辑，用 Seedream 完成局部修改。
`;

export const story = {
  lead: {
    src: `${assetRoot}/midjourney-v8-2.webp`,
    srcSet: `${assetRoot}/midjourney-v8-2-800.webp 800w, ${assetRoot}/midjourney-v8-2.webp 1600w`,
    sizes: "(min-width: 1024px) 52rem, calc(100vw - 2rem)",
    width: 1600,
    height: 1600,
    alt: {
      en: "A sculptural red lounge chair in a bright white room, generated with Midjourney 8.2",
      zhCN: "由 Midjourney 8.2 生成的红色雕塑感休闲椅，置于明亮的白色空间中",
    },
    caption: {
      en: "Midjourney 8.2 · HD · Raw",
      zhCN: "Midjourney 8.2 · 高清 · Raw",
    },
  },
  sections: [
    {
      kind: "gallery",
      eyebrow: {
        en: "MIDJOURNEY ON BERRYON",
        zhCN: "BERRYON 上的 MIDJOURNEY",
      },
      title: {
        en: "Three model generations, ready to direct from one canvas.",
        zhCN: "三代模型，在同一张画布上直接创作。",
      },
      body: {
        en: "Start from text or guide the result with an image. Choose 8.2, 8.1, or 7 directly, then turn on HD and Raw when the selected model supports them.",
        zhCN: "你可以从文字开始，也可以用图片引导结果。直接选择 8.2、8.1 或 7，并在所选模型支持时开启高清与 Raw 模式。",
      },
      images: [
        {
          src: `${assetRoot}/midjourney-v8-2.webp`,
          srcSet: `${assetRoot}/midjourney-v8-2-800.webp 800w, ${assetRoot}/midjourney-v8-2.webp 1600w`,
          sizes: "(min-width: 768px) 34rem, calc(100vw - 2rem)",
          width: 1600,
          height: 1600,
          alt: {
            en: "Red sculptural lounge chair generated with Midjourney 8.2",
            zhCN: "使用 Midjourney 8.2 生成的红色雕塑感休闲椅",
          },
          caption: {
            en: "Midjourney 8.2 · HD · Raw",
            zhCN: "Midjourney 8.2 · 高清 · Raw",
          },
        },
        {
          src: `${assetRoot}/midjourney-v8-1.webp`,
          srcSet: `${assetRoot}/midjourney-v8-1-600.webp 600w, ${assetRoot}/midjourney-v8-1.webp 1024w`,
          sizes: "(min-width: 768px) 17rem, calc(100vw - 2rem)",
          width: 1024,
          height: 1024,
          alt: {
            en: "Blue ceramic table lamp generated with Midjourney 8.1",
            zhCN: "使用 Midjourney 8.1 生成的蓝色陶瓷台灯",
          },
          caption: {
            en: "Midjourney 8.1 · Standard",
            zhCN: "Midjourney 8.1 · 标准",
          },
        },
        {
          src: `${assetRoot}/midjourney-v7.webp`,
          srcSet: `${assetRoot}/midjourney-v7-600.webp 600w, ${assetRoot}/midjourney-v7.webp 1024w`,
          sizes: "(min-width: 768px) 17rem, calc(100vw - 2rem)",
          width: 1024,
          height: 1024,
          alt: {
            en: "Transparent green and red chair generated with Midjourney 7",
            zhCN: "使用 Midjourney 7 生成的绿色与红色透明座椅",
          },
          caption: {
            en: "Midjourney 7 · Image-guided · Raw",
            zhCN: "Midjourney 7 · 图片引导 · Raw",
          },
        },
      ],
    },
    {
      kind: "workflow",
      eyebrow: {
        en: "SEEDREAM 5.0 PRO",
        zhCN: "SEEDREAM 5.0 PRO",
      },
      title: {
        en: "Mark the target, then describe the change.",
        zhCN: "先标出目标，再描述修改。",
      },
      body: {
        en: "Point to a detail or draw a rectangle around an area. Each annotation becomes a reference in the prompt, so multiple changes can be described without losing track of where they belong.",
        zhCN: "你可以点选一个细节，也可以用矩形框出一块区域。每个标注都会成为提示词里的引用，让多处修改也能清楚对应到各自的位置。",
      },
      steps: [
        {
          label: {
            en: "01 · Original",
            zhCN: "01 · 原图",
          },
          image: {
            src: `${assetRoot}/seedream-source.webp`,
            srcSet: `${assetRoot}/seedream-source-600.webp 600w, ${assetRoot}/seedream-source.webp 1200w`,
            sizes: "(min-width: 768px) 17rem, calc(100vw - 2rem)",
            width: 1200,
            height: 1200,
            alt: {
              en: "Original image of a red sculptural chair before Seedream editing",
              zhCN: "Seedream 编辑前的红色雕塑感座椅原图",
            },
          },
        },
        {
          label: {
            en: "02 · Annotate",
            zhCN: "02 · 标注",
          },
          image: {
            src: `${assetRoot}/seedream-annotation.webp`,
            srcSet: `${assetRoot}/seedream-annotation-800.webp 800w, ${assetRoot}/seedream-annotation.webp 1440w`,
            sizes: "(min-width: 768px) 17rem, calc(100vw - 2rem)",
            width: 1440,
            height: 900,
            alt: {
              en: "Berryon annotation editor with a point and rectangular selection on the chair",
              zhCN: "Berryon 标注编辑器中对座椅进行点选和矩形框选",
            },
          },
        },
        {
          label: {
            en: "03 · 2K result",
            zhCN: "03 · 2K 结果",
          },
          image: {
            src: `${assetRoot}/seedream-result.webp`,
            srcSet: `${assetRoot}/seedream-result-600.webp 600w, ${assetRoot}/seedream-result.webp 1200w`,
            sizes: "(min-width: 768px) 17rem, calc(100vw - 2rem)",
            width: 1200,
            height: 1200,
            alt: {
              en: "Seedream 5.0 Pro result with a green glass seat and a gold letter B above it",
              zhCN: "Seedream 5.0 Pro 生成的结果，座面变为绿色玻璃材质，上方增加金色字母 B",
            },
          },
        },
      ],
    },
    {
      kind: "comparison",
      eyebrow: {
        en: "BEFORE / AFTER",
        zhCN: "编辑前 / 编辑后",
      },
      title: {
        en: "Change the subject while keeping the scene.",
        zhCN: "修改主体，同时保留场景。",
      },
      body: {
        en: "Drag across the image to compare the original red chair with the finished 2K edit.",
        zhCN: "拖动图片，比较红色座椅原图与完成后的 2K 编辑结果。",
      },
      before: {
        src: `${assetRoot}/seedream-source.webp`,
        srcSet: `${assetRoot}/seedream-source-600.webp 600w, ${assetRoot}/seedream-source.webp 1200w`,
        sizes: "(min-width: 768px) 52rem, calc(100vw - 2rem)",
        width: 1200,
        height: 1200,
        alt: {
          en: "Original red sculptural chair",
          zhCN: "编辑前的红色雕塑感座椅",
        },
      },
      after: {
        src: `${assetRoot}/seedream-result.webp`,
        srcSet: `${assetRoot}/seedream-result-600.webp 600w, ${assetRoot}/seedream-result.webp 1200w`,
        sizes: "(min-width: 768px) 52rem, calc(100vw - 2rem)",
        width: 1200,
        height: 1200,
        alt: {
          en: "Edited chair with a green glass seat and a gold letter B",
          zhCN: "编辑后的座椅，带绿色玻璃座面与金色字母 B",
        },
      },
      beforeLabel: {
        en: "Original",
        zhCN: "原图",
      },
      afterLabel: {
        en: "Seedream edit",
        zhCN: "Seedream 编辑",
      },
      ariaLabel: {
        en: "Compare the original chair with the Seedream edit",
        zhCN: "比较座椅原图与 Seedream 编辑结果",
      },
    },
  ],
  cta: {
    en: "Open Berryon and start on the canvas",
    zhCN: "打开 Berryon，在画布上开始创作",
  },
} satisfies ChangelogStory;
