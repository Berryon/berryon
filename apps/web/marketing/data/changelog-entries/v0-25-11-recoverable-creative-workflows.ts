export const meta = {
  version: "v0.25.11",
  date: "2026-09-02",
  title: "Keep creative work moving when a step fails",
  titleZh: "某一步失败时，也能继续推进创作",
};

export const body = `
This update gives creative workflows a clearer way forward when an Agent or generation step does not finish: failed turns explain what happened and can be retried, references stay usable, and workflow results settle into a clear status.

**Retry an unfinished Agent turn.** If Agent cannot complete a request, Chat shows a clear error and lets you retry the same turn without rebuilding the prompt or re-adding its reference images.

**Keep visual context usable.** Reference chips stay stable in the conversation and provide a quick preview, making it easier to continue from an image.

**Know where generation stands.** Unexpected workflow stops now resolve to a clear retryable outcome, and completed workflow media can surface in Explore as expected.

Creative work has fewer dead ends: recover the request, keep its visual context, and continue from a result you can find.

- Retry an unfinished Agent turn from Chat
- Keep the original prompt and reference images available
- Preview and reuse image references more reliably
- Follow clearer outcomes for interrupted generation workflows
`;

export const bodyZh = `
这次更新让创作流程在 Agent 或生成步骤没有完成时更容易继续：失败的请求会说明发生了什么，可以直接重试，参考图仍然可用，生成工作流也会落到清晰的状态。

**重试未完成的 Agent 请求。** 如果 Agent 没有完成请求，Chat 会显示清楚的错误信息，并允许你直接重试这一轮，不必重新整理提示词或再次添加参考图。

**保留可用的视觉上下文。** 对话里的参考图 chip 会更稳定，并提供快速预览，让你更容易围绕一张图片继续创作。

**看清生成进行到哪里。** 意外中断的工作流现在会落到清楚、可以重试的结果；已经完成的工作流媒体也会按预期出现在 Explore 中。

创作过程少一些死路：恢复原请求，保留视觉上下文，并从一个找得到的结果继续推进。

- 在 Chat 中直接重试未完成的 Agent 请求
- 保留原提示词和参考图
- 更可靠地预览和继续使用参考图
- 更清楚地跟进中断的生成工作流
`;
