export const meta = {
  version: "v0.23.15",
  date: "2026-07-14",
  title: "Active generation feels steadier, and HD Restore results come back with the right shape",
  titleZh: "生成过程更稳了，HD Restore 结果也会带着正确尺寸回来",
};

export const body = `
This update focuses on a part of Berryon that matters most once work is already in motion: keeping active generation visible, and making sure finished results behave like the output you expected.

**Generation progress is now more recoverable when the app hits a temporary sync problem.** Instead of giving up too quickly after a few failed refresh attempts, Berryon now keeps trying in a more controlled way, which makes it easier for long-running tasks to stay connected and finish cleanly without you babysitting the page.

**HD Restore results now return with the right dimensions attached.** That means when an upscale finishes, Berryon can preserve the actual output size more reliably, so the finished result is easier to place, review, and continue working from without dimension-related surprises.

**The overall effect is less ambiguity while tasks are still in flight or just completed.** It is not a flashy new workflow, but it makes ongoing generation feel calmer when you are waiting on results and then immediately deciding what to do next.

- Keep active generation polling recoverable during temporary refresh failures
- Preserve the actual output dimensions of finished HD Restore results
- Make in-progress and just-finished tasks feel more dependable to continue from
`;

export const bodyZh = `
这次更新打磨的是一个很影响连续性的环节：当任务已经在跑时，进度能不能继续稳定同步；以及当结果刚刚完成时，回来的内容是不是能按你预期那样继续使用。

**当应用遇到暂时性的同步失败时，生成进度现在更容易自己恢复。** Berryon 不会再在少数几次刷新失败后过早放弃，而是会用更克制的方式继续重试，所以对一些耗时更长的任务来说，你不需要一直盯着页面，也更容易顺利等到结果回来。

**HD Restore 的结果现在也会带着正确的尺寸信息返回。** 这意味着当一条放大任务完成后，Berryon 能更可靠地保留真实输出尺寸，让你在放回画布、查看结果、继续往下处理时，少一些尺寸相关的意外。

**整体效果是：任务进行中和刚完成时，体验都会少一点不确定感。** 它不是那种很张扬的新功能，但当你在等待结果、然后马上决定下一步怎么做时，整个过程会更稳一些。

- 让活跃生成任务在临时刷新失败后仍然可以继续恢复同步
- 保留 HD Restore 完成结果的真实输出尺寸
- 让进行中和刚完成的任务更可靠，更容易顺着继续创作
`;
