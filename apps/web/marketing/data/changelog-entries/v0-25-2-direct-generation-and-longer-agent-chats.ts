export const meta = {
  version: "v0.25.2",
  date: "2026-08-07",
  title: "Create directly from Chat, keep longer Agent work moving",
  titleZh: "在 Chat 里直接生成，长对话也能顺畅继续",
};

export const body = `
This update makes the canvas Chat a more direct place to create and continue work.

**Choose how you want to create.** Switch between Agent, Generate image, and Generate video from the composer. In the generation modes, your prompt goes straight to the selected media model, while references can stay attached and the result appears back on the canvas.

**Longer conversations are easier to follow.** Earlier messages load as you move upward, while live replies keep the view with you when you are already at the latest message. If you scroll away, a clear jump-to-latest control helps you return when you are ready.

**Generation directions stay visible when timing gets in the way.** If a request cannot start right away, Berryon keeps it in the conversation so you can submit it later instead of losing the work you described.

Together, Chat feels more like a creation surface: choose the right mode, keep context nearby, and move from prompt to canvas with fewer interruptions.

- Generate images or videos directly from the Chat composer
- Keep reference images connected to direct generation
- Browse earlier Agent messages without losing your place
- Return to saved generation directions when you are ready
`;

export const bodyZh = `
这次更新让画布里的 Chat 更适合直接创作和继续推进工作。

**可以选择想要的创作方式。** 在输入框中切换 Agent、生成图片或生成视频。在图片/视频生成模式下，提示词会直接交给对应模型；参考图仍会随请求保留，生成结果也会回到画布上。

**更长的对话更容易跟进。** 向上浏览时可以加载更早的消息；当你停留在最新位置时，实时回复会继续跟随显示。如果你正在查看上面的内容，清晰的“跳到最新”入口会保留你的阅读位置，并在准备好时帮你回到最新消息。

**生成方向不会因为暂时无法开始而消失。** 如果请求不能立刻开始，Berryon 会把它保留在对话里，你可以稍后继续提交，不必重新描述刚才的想法。

放在一起看，Chat 更像一个连续的创作入口：选择合适的模式，把上下文留在手边，再从提示词走到画布，少一些中断。

- 直接从 Chat 输入框生成图片或视频
- 让参考图跟随直接生成请求
- 浏览更早的 Agent 消息，同时保留自己的阅读位置
- 准备好后继续提交已保存的生成方向
`;
