export const meta = {
  version: "v0.25.8",
  date: "2026-08-26",
  title: "Move from creative intent to action more directly",
  titleZh: "更直接地把创作意图变成行动",
};

export const body = `
This update makes Agent more direct when you are ready to turn a decision into canvas work: explicit image, video, and character requests go straight into generation, follow-up revisions stay grounded in the latest result, and multi-step canvas edits are easier to trust.

**Move from request to generation.** When you explicitly ask Agent to create an image, video, or character, the task is submitted directly from Chat and its live status remains visible there. You can keep the creative conversation moving without an extra confirmation step.

**Continue from the result you just made.** Revision requests that refer to the current or previous result can carry the latest generated image forward as visual context. You can also select an image result on the canvas and add it back to the composer as a reference for the next direction.

**Let Agent finish the canvas work it started.** Multi-step requests can continue across ordered canvas actions, while updates to notes and layout preserve the content you asked to keep. Status feedback is tied to the action result, so the conversation is clearer about what actually happened.

This keeps the loop from decision to generation to revision closer together: ask when ready, build on what you see, and keep the working context on the canvas.

- Submit explicit Agent image, video, and character requests directly
- Carry the latest generated image into a follow-up revision
- Reuse an image result as a reference from the canvas
- Keep multi-step canvas actions and note edits easier to follow
`;

export const bodyZh = `
这次更新让 Agent 在你准备把决定变成画布工作时更直接：明确的图片、视频和角色请求会直接进入生成，后续修改会继续围绕最新结果，多步画布操作也更容易确认实际发生了什么。

**从请求直接进入生成。** 当你明确要求 Agent 创建图片、视频或角色时，任务会直接从 Chat 提交，实时状态也会留在对话中。少一个额外确认步骤，创作对话可以继续向前。

**围绕刚刚做出的结果继续。** 当你在后续修改中提到当前或上一版结果时，最新生成图片可以作为视觉上下文继续带入。你也可以在画布中选中图片结果，把它重新添加到输入框，作为下一次创作的参考。

**让 Agent 把画布工作做完。** 多步请求可以按顺序继续执行；修改笔记和布局时，会保留你要求保留的内容。状态反馈会跟随动作的实际结果，让对话更清楚地说明已经发生了什么。

这样一来，从做出决定，到生成结果，再到继续修改的循环会更连贯：准备好后直接提出请求，围绕看到的结果继续推进，并把工作上下文留在画布中。

- 直接提交明确的 Agent 图片、视频和角色生成请求
- 在后续修改中继续使用最新生成的图片
- 从画布中把图片结果重新作为参考图使用
- 更容易跟进多步画布操作和笔记修改
`;
