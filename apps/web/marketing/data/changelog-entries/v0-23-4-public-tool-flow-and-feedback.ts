export const meta = {
  version: "v0.23.4",
  date: "2026-05-29",
  title: "Public tools are easier to try, and early workflow feedback is clearer",
  titleZh: "公开工具页更容易上手了，早期工作流反馈也更清楚了",
};

export const body = `
This update tightens the first few minutes of using Berryon. The goal is not to add more surface area, but to make public tool pages easier to start with, easier to evaluate quickly, and a little more consistent when you decide to keep going.

**Public tool pages now do a better job guiding the first run.** Focused tool flows such as background removal and image upscaling are more direct to start, while prompt-based pages do a better job showing the example, model fit, output format, and likely result shape before you commit to a run.

**It is easier to judge whether a tool matches your use case before spending more time.** Public pages now surface stronger preview context, and the background remover includes clearer before-and-after examples across product photos, portraits, and object cutouts so you can tell more quickly whether the workflow fits the kind of asset you need.

**A few small workflow details are also more polished.** Waiting states feel more intentional, and publishing work to Explore now asks for clearer categorization up front, which helps public browsing stay more organized.

- Make public tool pages easier to start and evaluate before entering the full canvas
- Add clearer preview context and stronger examples for background-removal workflows
- Improve early workflow feedback and keep Explore publishing more structured
`;

export const bodyZh = `
这次更新主要收紧了 Berryon 前几分钟的使用体验。重点不是堆更多页面，而是让公开工具页更容易开始、更容易快速判断值不值得继续，也让你决定往下做时整体更一致一些。

**公开工具页现在更会引导第一次试跑。** 像背景移除、图片放大这类聚焦型工具，现在上手路径更直接；而基于 prompt 的页面，也会更清楚地告诉你示例方向、适合的模型、输出比例，以及大致会得到什么样的结果，再决定是否开始生成。

**在投入更多时间之前，你会更容易判断一个工具是否适合自己的场景。** 公开页面现在提供了更强的预览上下文；背景移除页也补上了更清楚的 before / after 示例，覆盖商品图、人像和物体抠图，让你更快判断这条工作流是不是你当前真正需要的。

**一些小但高频的流程细节也更顺了。** 等待状态更有明确反馈，发布到 Explore 时也会更早要求选择清晰分类，让公开浏览保持更整齐、更容易理解。

- 让公开工具页在进入完整画布前更容易开始，也更容易判断是否合适
- 为背景移除等工作流补充更清楚的预览上下文和示例
- 优化早期流程反馈，并让 Explore 发布结构更清晰
`;
