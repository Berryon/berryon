export const meta = {
  version: "v0.25.24",
  date: "2026-09-22",
  title: "Research with Agent, keep creating",
  titleZh: "让 Agent 查资料，创作继续向前",
};

export const body = `
This update gives Agent better context before you change the canvas or start a generation.

**Search the public web from Canvas.** Ask Agent for current facts, brand research, or creative references. It can show the source links in its process trace and use the findings in its answer before you decide what to make. Search results remain references; images are not imported automatically.

**Keep image edits closer to the source.** When you ask Agent to edit a selected image, it can inspect the image's real dimensions and choose compatible model settings before generation. That helps preserve the intended framing instead of relying on the canvas card's display size.

**See what happens when a generation is uncertain.** Generation tasks now show a clear confirmation state when a result is delayed, recover when possible, and settle safely when they cannot complete. If a task ultimately fails after the result cannot be confirmed, the reservation is released automatically.

- Search current public information and open attributed sources from Canvas
- Use image-aware dimensions and model-compatible settings for reference edits
- Follow delayed generations with clearer status and automatic reservation release
`;

export const bodyZh = `
这次更新让 Agent 在开始创作前获得更可靠的上下文，也让异常中的生成任务更容易判断和恢复。

**在画布里搜索公开网页。** 你可以让 Agent 查询当前事实、品牌研究或创意参考。它会在过程记录中展示来源链接，并把检索结果用于回答和后续讨论；搜索结果只是参考，图片不会被自动导入。

**让参考图片编辑更贴合原图。** 当你让 Agent 编辑选中的图片时，它可以读取图片的实际尺寸，并在生成前选择模型支持的参数。这样更容易保持原图构图，而不是把画布卡片的显示尺寸当成图片尺寸。

**生成遇到延迟时，状态更清楚。** 生成任务现在会在结果延迟时明确显示确认状态，能恢复时继续恢复，无法完成时安全结束。如果最终无法确认结果并失败，预留的生成请求会自动释放。

- 在画布中查询当前公开信息，并打开带来源的网页
- 参考图片编辑使用感知图片尺寸和模型兼容的参数
- 更清楚地跟踪延迟生成，并在最终失败时自动释放预留请求
`;
