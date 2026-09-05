export const meta = {
  version: "v0.25.1",
  date: "2026-08-04",
  title: "Agent task states now stay aligned with real actions",
  titleZh: "Agent 的任务状态现在会和实际动作保持一致",
};

export const body = `
This update makes Agent's live task feedback more trustworthy: the canvas should only show progress when Berryon has confirmed what action is actually taking place.

**Progress messages now stay aligned with accepted actions.** If a request cannot be carried out as intended, Berryon is less likely to show a misleading in-progress state before surfacing the issue.

**That makes Agent easier to follow during real work.** Generation and canvas-action indicators now give you a clearer signal about what Berryon has accepted, so an unsuccessful request is less likely to look like a task that is still running.

It is a small reliability improvement, but it matters when you are moving quickly between conversation and canvas work: the live state should help you decide what to do next, not make you second-guess what just happened.

- Read Agent task feedback with fewer misleading in-progress states
- Tell more quickly when a request was not accepted as an active action
- Keep live Agent conversations and canvas work easier to trust
`;

export const bodyZh = `
这次更新让 Agent 的实时任务反馈更可信：只有在 Berryon 确认实际要进行的动作后，画布才会展示对应的进行中状态。

**进行中的提示现在会和实际接受的动作保持一致。** 如果请求无法按预期执行，Berryon 会更直接地呈现问题，不再先显示容易误导的进行中状态，让你误以为任务还在继续。

**这让 Agent 在真实工作中更容易跟进。** 生成和画布操作的状态会更清楚地反映 Berryon 已经接受的动作，因此当请求没有成功执行时，你能更快判断下一步，而不必反复猜测刚才发生了什么。

这是一个小幅的可靠性改进，但在对话和画布之间快速推进工作时很重要：实时状态应该帮助你决定下一步，而不是让你怀疑任务到底有没有开始。

- 查看 Agent 任务反馈时，少遇到误导性的进行中状态
- 更快判断请求是否真的被接受为正在执行的动作
- 让实时 Agent 对话和画布工作更值得信赖
`;
