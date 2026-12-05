export const meta = {
  version: "v0.24.6",
  date: "2026-07-27",
  title: "Agent replies stay cleaner while streaming, and longer chats feel steadier",
  titleZh: "Agent 流式回复更干净了，长对话也更稳了",
};

export const body = `
This update improves a part of Berryon that matters once you are deep into an active back-and-forth with the Agent: reading replies as they arrive, and staying in the same conversation without the session starting to feel heavy or unreliable.

**Agent replies now stay cleaner while they stream in.** In some cases, assistant messages could briefly surface formatting-like noise or feel awkward as the response was arriving live. That stream is now handled more cleanly, so what you read feels closer to the final answer from the first moments onward.

**Longer chat sessions also hold up more steadily behind the scenes.** Berryon now handles growing Agent history in a more controlled way, which helps active canvas conversations stay responsive and predictable even after more back-and-forth has built up in the same project.

**The result is a calmer chat experience during real work.** You can keep pushing on a task without the conversation feeling as brittle, whether you are watching a reply form in real time or returning to a project with a longer Agent thread already attached.

- Read streaming Agent replies with less visual noise while answers arrive
- Keep longer project conversations feeling steadier during ongoing work
- Stay in the same canvas session with fewer chat-state distractions
`;

export const bodyZh = `
这次更新打磨的是 Berryon Agent 在连续对话里的两个体感问题：回复一边生成一边显示时，读起来够不够干净；以及当同一个项目里的来回对话越来越长之后，整个会话还能不能保持稳定、顺手。

**Agent 的流式回复现在会更干净地显示出来。** 之前在一些情况下，assistant 的回复在实时到达时可能会短暂带出一些像格式残留一样的噪音，或者让阅读衔接显得有点别扭。现在这段流式输出处理得更干净了，所以从回复刚开始出现时，读起来就更接近最终应该呈现的样子。

**更长的聊天会话在背后也会稳一些。** Berryon 现在会用更克制的方式处理不断增长的 Agent 历史，因此当同一个项目里积累了更多来回对话后，活跃会话也更容易保持响应和一致性，不会那么容易显得越来越重或越来越不可靠。

**放在一起看，它让真实工作中的聊天体验更平静。** 无论你是在盯着一条回复实时生成，还是回到一个已经有较长 Agent 线程的项目里继续推进任务，对话本身都会少一点脆弱感。

- 回复实时出现时，阅读过程更少被可见噪音打断
- 同一项目里的长对话在持续使用时更稳一些
- 在同一个画布会话里继续推进任务时，少一些聊天状态干扰
`;
