export const meta = {
  version: "v0.23.7",
  date: "2026-06-09",
  title: "Finished tasks are easier to clear, and assistant resets feel cleaner",
  titleZh: "已完成任务更容易清理了，assistant 重新开始也更干净了",
};

export const body = `
This update focuses on a small but very real part of longer Berryon sessions: keeping your workspace history tidy after you have already reviewed what matters.

**You can now remove finished tasks from task history once you are done with them.** Completed, failed, or cancelled runs no longer have to stay in the list forever, which makes it easier to keep recent work focused on what still needs attention. Media you already placed on the canvas stays where it is.

**Starting over with the assistant is also more reliable now.** Clearing a conversation does a better job resetting the full assistant session, so older runtime cards and run history are less likely to hang around when you want a clean slate.

**Together, this makes longer projects feel less cluttered.** After a few rounds of generation, comparison, and backtracking, it is easier to clear away finished runs and continue from a calmer workspace state.

- Delete completed, failed, or cancelled tasks from project task history
- Keep media already placed on the canvas even after removing a task record
- Make assistant clears reset conversation state more completely before a fresh start
`;

export const bodyZh = `
这次更新聚焦在一个很小、但在长时间使用 Berryon 时非常真实的环节：当你已经看完该看的结果之后，怎样把工作区历史整理得更干净。

**现在你可以把已经结束的任务从任务历史里移除了。** 已完成、失败或已取消的任务不需要再一直留在列表里，这会让最近的任务记录更聚焦在“还需要处理什么”上。已经放到画布上的媒体不会受影响，依然会保留在那里。

**assistant 的重新开始也更可靠了。** 清空对话时，现在会更完整地重置整个 assistant 会话，所以当你想从一个干净状态重新开始时，旧的运行卡片和历史残留更不容易继续挂在那里。

**放在一起看，它让长一点的项目更不容易变乱。** 当你经历了几轮生成、比较和回看之后，现在更容易清掉已经结束的那部分，再从一个更清爽的工作区状态继续往下做。

- 支持从项目任务历史中删除已完成、失败或已取消的任务
- 删除任务记录后，已经放到画布上的媒体仍会保留
- 清空 assistant 对话时，更完整地重置会话状态，方便重新开始
`;
