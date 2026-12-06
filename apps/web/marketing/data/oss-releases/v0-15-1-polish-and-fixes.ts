export const meta = {
  version: "v0.15.1",
  date: "2026-04-24",
  title: "Polish pass — task details, slow-model timeouts, prettier dialogs",
  titleZh: "细节打磨 — 任务详情、慢模型超时、更美的对话框",
};

export const body = `
Small but long-overdue cleanups.

**Task detail modal.** Click any past task on the canvas to open a modal with its full prompt, model, parameters, and every output it produced. Handy when you want to retrace "what was I doing here" on an older generation.

**Slow models now actually finish.** GPT Image 2 and other high-quality models sometimes took long enough to hit the old client-side timeout and fail right at the end. Timeouts have been raised so those generations complete properly.

**Prettier prompts and confirmations.** Replaced the browser's default \`prompt()\` and \`confirm()\` popups with proper in-app dialogs — consistent styling, keyboard-friendly, no more jarring native blocks mid-creative-flow.

- Opening any non-preview task from the canvas shows a detailed modal
- Raised client-side timeouts for long-running image models
- All rename / delete confirmations now use themed dialogs
- Accessibility fixes for preview modals (screen reader titles and descriptions)
`;

export const bodyZh = `
一些积压已久的细节修复。

**任务详情弹窗。** 点击画布上任何过往任务，弹出该任务的完整提示词、所用模型、参数、以及所有产出。回过头看"当时在做什么"时很实用。

**慢模型不再在最后一刻超时。** GPT Image 2 等高质量模型偶尔会因客户端超时值太短，跑到最后才失败。已经调高超时时间，让这类生成能跑完。

**更美的提示与确认框。** 把浏览器原生的 \`prompt()\` 和 \`confirm()\` 弹窗换成了应用内的对话框 — 样式统一、键盘友好、不再打断创作节奏。

- 画布上任意非预览任务点开即可查看详情
- 调高慢速图像模型的客户端超时阈值
- 所有重命名 / 删除确认框改用应用内主题对话框
- 修复预览弹窗的无障碍标记（读屏标题与描述）
`;
