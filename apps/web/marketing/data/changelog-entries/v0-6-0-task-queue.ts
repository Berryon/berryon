export const meta = {
  version: "v0.6.0",
  date: "2026-03-09",
  title: "Task queue — generate at scale without blocking",
  titleZh: "任务队列 — 批量生成不阻塞",
};

export const body = `
Behind the scenes, all generation now flows through a real task queue with concurrency control and live progress streaming.

- Submit dozens of tasks in parallel — the queue manages dispatch
- Live progress via SSE, with automatic recovery if you refresh mid-generation
- New task panel shows what's running, what's queued, and what recently finished
- Cancel and retry actions for any task
`;

export const bodyZh = `
所有生成任务现在都走一个真正的任务队列，带并发控制和实时进度推送。

- 一次提交几十个任务，队列统一调度
- 通过 SSE 实时推送进度，刷新也能自动恢复
- 任务面板清晰展示进行中、排队中、已完成
- 所有任务都支持取消与重试
`;
