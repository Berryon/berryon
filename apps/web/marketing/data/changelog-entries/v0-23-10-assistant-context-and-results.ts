export const meta = {
  version: "v0.23.10",
  date: "2026-06-18",
  title: "Assistant context holds together better, and image results are easier to review",
  titleZh: "assistant 上下文更连贯了，图像结果也更容易回看比较",
};

export const body = `
This update improves a part of Berryon that tends to matter more over longer sessions: remembering what context you gave the assistant, and making it easier to read the results that came back.

**Reference context now stays more visible in the conversation.** When you start from attached or selected visuals, Berryon does a better job preserving that context in the chat flow, so it is easier to remember what the assistant was responding to when you continue the thread later.

**Generated image results are also easier to scan and compare.** Result cards now behave more consistently across different layouts and aspect ratios, which makes batch outputs feel less awkward when you are reviewing directions side by side.

**Together, this makes follow-up turns feel steadier.** You can return to an earlier assistant exchange, recognize the references and outcome more quickly, and continue from there with less reconstruction work.

- Keep assistant reference context more legible across longer chats
- Make generated image batches easier to review across different result layouts
- Reduce the amount of backtracking needed before continuing a previous thread
`;

export const bodyZh = `
这次更新打磨的是一个在长一点的 Berryon 会话里会越来越重要的环节：你之前给 assistant 的上下文还能不能顺着保留下来，以及生成回来之后的结果是不是更容易读懂。

**参考内容现在会更清楚地留在对话里。** 当你从上传素材或画布里选中的视觉内容开始时，Berryon 现在会更好地把这层上下文保留在聊天流程中，所以当你稍后继续同一段对话时，更容易想起 assistant 当时到底是在基于什么给出回应。

**生成出来的图片结果也更容易浏览和比较了。** 不同版式和不同比例下的结果卡片现在表现得更一致，所以当你需要并排看几组方向时，整批结果不会那么别扭。

**放在一起看，它让后续追问更稳了。** 你可以回到之前的一段 assistant 对话，更快认出当时的参考内容和产出结果，再从那个位置继续往下推进，而不用先花很多时间重新还原上下文。

- 在更长的 assistant 对话里，让参考上下文更容易识别
- 让不同结果版式下的图片批量回看更顺手
- 在继续旧线程之前，减少重新还原上下文的成本
`;
