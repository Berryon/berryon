export const meta = {
  version: "v0.25.10",
  date: "2026-09-01",
  title: "Keep every creative turn in context",
  titleZh: "让每一轮创作都清楚留在上下文中",
};

export const body = `
This update makes project Chat easier to follow when you move between conversation, image generation, and video generation: your requests keep their mode, Berryon Agent replies are clearly identified, and progress stays with the turn that started it.

**Tell user turns and Agent replies apart.** A clearer visual hierarchy makes it easier to scan a conversation and know who said what, especially after several creative iterations.

**See the mode for each creative turn.** Agent, image, and video requests retain a visible mode label, so the project timeline keeps the context of how each result began.

**Keep progress with the right request.** When a new request starts before an earlier action finishes, status updates stay attached to the work they describe instead of appearing to belong to the newer turn.

Chat now gives each creative step a clearer place in the story, from the first request to the result and the next direction.

- Distinguish your requests from Berryon Agent replies at a glance
- See whether a turn belongs to Agent, image, or video creation
- Keep generation progress with the request it belongs to
- Follow a clearer project Chat timeline across iterations
`;

export const bodyZh = `
这次更新让项目 Chat 更容易跟进普通对话、图片生成和视频生成之间的切换：每条请求会保留对应模式，Berryon Agent 的回复会明确标识，进度也会跟随发起它的那一轮。

**一眼分清请求和 Agent 回复。** 更清楚的视觉层次让你在多轮创作之后，仍然容易看出每句话来自哪里。

**看清每一轮创作的模式。** Agent、图片和视频请求都会保留可见的模式标识，让项目时间线保留每个结果开始时的上下文。

**让进度跟随正确的请求。** 当上一项工作尚未完成、你又开始新的请求时，状态更新会留在它所描述的工作旁边，不会看起来属于更新的一轮。

现在，Chat 会为每一步创作保留更清楚的位置，从第一次请求，到生成结果，再到下一步方向。

- 一眼区分你的请求和 Berryon Agent 的回复
- 看清每一轮属于 Agent、图片还是视频创作
- 让生成进度始终对应正确的请求
- 更清楚地跟进跨多轮迭代的项目 Chat 时间线
`;
