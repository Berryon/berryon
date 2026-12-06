export const meta = {
  version: "v0.24.7",
  date: "2026-07-28",
  title: "Agent-generated results line up more predictably on the canvas",
  titleZh: "Agent 在画布里生成多个结果时，排布会更稳、更好读",
};

export const body = `
This update improves a small but very visible part of working with Berryon's Agent on the canvas: the moment when the assistant starts multiple generation tasks for you and drops those in-progress items into your workspace.

**Agent-generated placeholders are less likely to pile on top of each other now.** When Berryon creates several image results in one go, the canvas places those in-progress items more deliberately from the start, instead of making them feel cramped or partially stacked.

**That makes multi-result generation easier to read while work is still running.** You can see separate outputs more clearly, keep track of what the Agent is making, and stay oriented without needing to immediately drag placeholders apart just to understand the state of the task.

**It is a small fix, but a real workflow one.** If you use the Agent to generate multiple assets directly onto the canvas, the workspace should now feel a bit more orderly at the exact moment those results first appear.

- See multiple Agent-generated placeholders land with clearer spacing
- Follow multi-result generation without untangling overlapping canvas items first
- Keep the canvas easier to scan while several outputs are still in progress
`;

export const bodyZh = `
这次更新打磨的是 Berryon Agent 在画布里一个很小、但非常显眼的瞬间：当它一次帮你发起多个生成任务，并把这些“进行中”的结果先放到工作区里时，第一眼看上去是不是清楚、顺手。

**Agent 生成的占位内容现在更不容易互相压在一起。** 当 Berryon 一次生成多个图片结果时，画布会从一开始就用更规整的方式摆放这些进行中的内容，而不是让它们显得拥挤、部分重叠，影响判断。

**这让多结果生成在任务进行中也更容易读。** 你可以更清楚地区分不同输出，知道 Agent 正在生成什么，也不需要一上来就先手动把占位拖开，才能看懂当前状态。

**它是一个小修复，但确实属于工作流修复。** 如果你会直接让 Agent 在画布上生成多个素材，那么这些结果第一次出现时，整个工作区现在应该会显得更有秩序一些。

- 一次生成多个结果时，占位落点之间会更清楚地拉开间距
- 查看多结果生成过程时，不必先处理重叠占位才能读懂状态
- 在多个输出同时进行时，画布整体更容易扫读
`;
