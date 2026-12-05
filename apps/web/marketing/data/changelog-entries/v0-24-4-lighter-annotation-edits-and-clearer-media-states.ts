export const meta = {
  version: "v0.24.4",
  date: "2026-07-23",
  title:
    "Annotation edits take fewer credits now, and in-progress media is easier to read correctly",
  titleZh: "批注编辑现在更省算力了，生成中的媒体状态也更容易看明白",
};

export const body = `
This update improves a part of Berryon that matters once you are iterating directly on the canvas: making local changes to an image, checking what a task is really doing while it is still running, and keeping that flow feeling a bit lighter instead of wasteful.

**Annotation-based image edits now take fewer credits.** When you mark up an existing image and ask Berryon to change only specific areas, the edit path now uses a lighter default setup, so it is less expensive to make targeted adjustments without starting over from scratch.

**Media placeholders are also less misleading while work is still in progress.** Berryon no longer treats the canvas frame size as if it were the final media resolution, which makes draft and generating states easier to read without drawing the wrong conclusion about output quality.

**A few supporting canvas steps are lighter behind the scenes as well.** Annotation guides are handled more efficiently and the workspace avoids one idle visual effect, which helps this part of the flow feel a little less heavy during routine use.

- Spend fewer credits when using annotations to refine part of an image
- Read draft and generating media states without mistaking frame size for output resolution
- Keep annotation-driven canvas work a bit lighter during repeated edits
`;

export const bodyZh = `
这次更新打磨的是画布里一个很实际的使用阶段：你已经有了一张图，想基于它做局部修改；你还在等任务完成，但需要先看懂当前状态；以及整个过程是否显得轻一点，而不是每一步都像在“重来一次”。

**基于批注的图片编辑现在会消耗更少算力。** 当你在已有图片上圈出局部区域并让 Berryon 只修改这些位置时，这条编辑路径现在默认会使用更轻的方案，让你在做定向微调时不必总是付出和从头生成接近的成本。

**媒体占位状态在生成过程中也不再那么容易误导。** Berryon 现在不会再把画布上的显示框尺寸当成最终输出分辨率来展示，所以在草稿态或生成中查看媒体时，更容易正确理解当前状态，而不会对成品质量产生错误预期。

**一些配套的画布步骤在背后也更轻了。** 批注引导图的处理方式更高效了，工作区里也少了一个闲置时的视觉负担，让这条工作流在日常反复编辑时更顺一些。

- 用批注微调图片局部内容时，消耗更少算力
- 查看草稿态和生成中媒体时，不会把显示框尺寸误认为最终分辨率
- 让基于批注的画布编辑在连续使用时更轻一些
`;
