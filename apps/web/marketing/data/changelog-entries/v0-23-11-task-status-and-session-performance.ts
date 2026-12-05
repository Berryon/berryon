export const meta = {
  version: "v0.23.11",
  date: "2026-06-29",
  title: "Task status holds together better, and longer sessions feel lighter",
  titleZh: "任务状态更连贯了，长一点的使用过程也更轻快了",
};

export const body = `
This update focuses on a part of Berryon that shows up after you have already started generating: checking task progress, coming back to older runs, and keeping the workspace responsive while that activity stays in motion.

**Task status now stays more consistent when you reopen or revisit generation runs.** Berryon does a better job preserving the state you expect to see in the task center, especially when you jump back into a specific task to review what was requested and how it finished.

**Background task updates are also lighter during active sessions.** Ongoing generation checks now put less pressure on the workspace, which helps larger projects feel steadier when multiple tasks are still moving through the queue.

**A few interaction paths around the assistant and app startup also feel more responsive.** The result is not a dramatic redesign, but a calmer day-to-day flow when you are monitoring progress, comparing outcomes, and continuing longer creative threads.

- Keep task center state more reliable when returning to existing generation runs
- Make active task updates feel lighter during longer work sessions
- Reduce some of the small UI friction around monitoring progress and continuing work
`;

export const bodyZh = `
这次更新打磨的是一个通常发生在你已经开始生成之后的环节：查看任务进度、回到之前的任务继续看，以及在这些动作持续发生时，让整个工作区保持更稳。

**现在重新打开或回看某个生成任务时，任务状态会更一致。** Berryon 会更好地保留你原本预期会看到的任务中心状态，尤其是当你回到某个具体任务，想确认当时提交了什么、最后是怎样结束的时候，这个过程会更连贯。

**活跃任务在后台更新时也更轻了。** 正在进行中的生成任务现在会用更克制的方式同步状态，所以当一个项目里同时有多条任务在排队或运行时，整个工作区会更稳一些。

**assistant 附近的一些交互和应用启动过程也更利落了一点。** 它不是那种很张扬的大改版，但当你一边盯进度、一边比较结果、再继续往下做更长的创作流程时，日常体验会更顺。

- 回到已有生成任务时，让任务中心状态更可靠
- 在更长的工作会话里，让活跃任务的状态更新更轻
- 减少查看进度、回看结果、继续创作时的一些细小阻力
`;
