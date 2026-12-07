export const meta = {
  version: "v0.25.7",
  date: "2026-08-25",
  title: "Agent can see references and preview generations",
  titleZh: "Agent 可以看懂参考图，生成前先预览",
};

export const body = `
This update gives Agent better visual context and a clearer checkpoint before credit-using work: attached images can inform the current request, generation directions can be reviewed before they start, and canvas actions only report completion after the change is saved.

**Give Agent the actual reference.** Images attached to an Agent message are now available as visual input, so you can ask for feedback, planning, or a transformation while keeping the reference close to the request.

**Review a generation before it starts.** Image, video, and character requests now appear as a review card before submission. Confirm the direction when it is ready; credits are used only after you confirm.

**Trust the canvas status.** Agent canvas changes now stay in progress until Berryon confirms the edit was applied and saved. If the target is missing or the save fails, the conversation reports the problem instead of showing a false success.

This keeps the handoff between reference, instruction, and canvas work easier to follow. You also get a moment to check a generation before it becomes a task.

- Attach reference images that Agent can use as visual input
- Review Agent image, video, and character directions before starting
- Confirm generation only when the direction is ready
- See canvas actions marked complete after they are saved
`;

export const bodyZh = `
这次更新让 Agent 获得更有用的视觉上下文，也为会消耗积分的生成增加清晰的确认环节：消息中的参考图可以参与当前请求，生成方向会在开始前等待检查，画布操作也只有在变更保存后才会显示完成。

**让 Agent 直接看到参考图。** 附加在 Agent 消息中的图片现在会作为视觉输入参与当前请求。你可以围绕参考图请求评价、规划或变体处理，不必把图像信息全部重新写成文字。

**生成前先检查方向。** 图片、视频和角色生成请求现在会先显示检查卡片。确认方向后再提交；只有确认后才会使用积分。

**让画布状态反映真实结果。** Agent 对画布的修改会等到变更应用并保存后才显示完成；如果找不到目标或保存失败，对话会报告问题，不会显示成功。

这样一来，从参考图到指令，再到画布中的实际结果，整个交接过程更容易跟进；在生成真正开始前，你也多了一次检查方向的机会。

- 附加 Agent 可以使用的参考图
- 在开始前检查 Agent 的图片、视频和角色生成方向
- 确认方向后再开始生成
- 只在画布操作保存后显示完成
`;
