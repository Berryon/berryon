export const meta = {
  version: "v0.23.6",
  date: "2026-06-04",
  title: "Task history is easier to scan, compare, and carry forward",
  titleZh: "任务记录现在更容易浏览、比较和继续推进了",
};

export const body = `
This update refines another high-frequency part of actually working in Berryon: going back through recent runs, understanding what each task did, and deciding which result is worth keeping or publishing.

**Task results now hold their natural shape more consistently while you review them.** Recent runs are easier to scan without everything collapsing into the same crop, which makes it simpler to judge composition, framing, and output differences at a glance.

**Important run context is easier to recover when you compare directions.** Task views now surface more of the useful details around a run, including the prompt and key generation settings, so it takes less backtracking to understand why one result worked better than another.

**Choosing results to keep or publish feels more deliberate.** When you open task history and review selected outputs, the layout stays more focused on the media itself, which makes it easier to inspect candidates before moving them forward.

- Preserve more natural image and video layout while reviewing task history
- Surface prompt and generation context more clearly when comparing runs
- Make result selection feel steadier before continuing or publishing work
`;

export const bodyZh = `
这次更新继续打磨了 Berryon 里一个非常高频的真实使用环节：回看最近跑过的任务、理解每次任务到底做了什么，以及判断哪一个结果值得留下或继续发布。

**任务结果在回看时会更稳定地保留原本的画面形态。** 最近的生成记录不再更容易被压成同一种裁切，你会更容易直接比较构图、取景和输出差异，不用先在脑中还原画面比例。

**比较不同方向时，也更容易找回当时的生成上下文。** 任务视图现在会更清楚地带出 prompt 和关键生成参数，让你在回看结果时，不必频繁倒回去猜“这一张为什么更对”。

**决定保留或发布哪些结果时，整个过程也更专注于作品本身。** 打开任务记录、筛选候选结果时，版面会更聚焦在媒体内容上，让你在继续推进或发布之前，更容易先看清楚值得保留的方向。

- 回看任务历史时，更好地保留图片和视频的自然版式
- 比较不同结果时，更清楚地看到 prompt 和生成上下文
- 在继续推进或发布前，让结果筛选和检查过程更稳、更顺
`;
