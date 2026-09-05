export const meta = {
  version: "v0.24.5",
  date: "2026-07-26",
  title: "Agent thinking is easier to read now, and replies arrive more smoothly",
  titleZh: "现在更容易看懂 Agent 正在思考什么，回复衔接也更顺了",
};

export const body = `
This update improves a small but important part of working with Berryon's Agent: the moment after you send a request, when you are waiting to understand whether the assistant is still reasoning, about to respond, or has quietly stalled.

**The Agent now gives a clearer visual signal while it is still thinking.** Instead of a more generic loading state, the chat panel now makes that pause easier to read as an active step in the conversation, so it feels more intentional when a reply takes a moment to form.

**Replies also transition out of that thinking state more smoothly.** Once the Agent starts answering, the response is less likely to feel interrupted or awkwardly reset, which makes longer assistant turns easier to follow from the first words onward.

**Together, this makes the assistant feel calmer during live work.** You spend less time guessing whether Berryon is still working, and the handoff from waiting to reading feels more continuous when you stay inside an active canvas session.

- Read the Agent's in-between state more clearly while waiting for a reply
- Follow longer replies with less interruption once the answer starts arriving
- Keep chat on the canvas feeling steadier during active back-and-forth work
`;

export const bodyZh = `
这次更新打磨的是 Berryon Agent 里一个很小、但很影响体感的时刻：你刚发出请求之后，等待的那几秒里，能不能看明白它是在继续思考、马上要回复，还是像卡住了一样没有下文。

**Agent 现在会用更清楚的方式告诉你它仍在思考。** 聊天面板里的等待状态不再只是一个比较泛的加载提示，而是更像对话中的一个明确阶段，所以当回复需要一点时间组织时，这段停顿会显得更合理，也更可读。

**从思考状态切换到正式回复时也更顺了。** 一旦 Agent 开始回答，内容现在更不容易出现像被打断或重新起头的感觉，因此在看较长回复时，从第一句话开始就更容易顺着读下去。

**放在一起看，它让实时创作里的 assistant 体验更平静了。** 你不必反复猜测 Berryon 到底还在不在工作，而从“等待”切到“开始阅读回复”的衔接，也会在持续创作的会话里显得更连贯。

- 等回复时，更容易读懂 Agent 当前所处的中间状态
- 一旦开始回答，较长回复的阅读过程更少被打断
- 让画布里的来回对话在持续创作时显得更稳一些
`;
