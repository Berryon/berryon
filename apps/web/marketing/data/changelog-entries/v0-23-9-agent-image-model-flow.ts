export const meta = {
  version: "v0.23.9",
  date: "2026-06-17",
  title: "Assistant image generation is easier to steer before you send",
  titleZh: "assistant 图像生成现在在发出前更容易控制方向了",
};

export const body = `
This update refines a small but high-frequency moment in Berryon: choosing how the assistant should generate before you hit send.

**Image and video model picking is now easier to reach from the composer.** The model menu sits more cleanly with the chat controls, so it takes less hunting to switch directions before you start a run.

**Automatic image generations also start from a clearer default.** When the assistant kicks off an image run for you, Berryon now follows a more consistent image-model path by default, which makes the result feel less surprising when you are moving quickly.

**Together, this makes assistant-led generation feel more predictable.** You spend less time second-guessing which model will be used, and more time staying inside the actual creative loop.

- Make model switching easier to access directly from the assistant composer
- Give automatic image generations a more consistent default starting point
- Reduce guesswork before sending an assistant-driven image run
`;

export const bodyZh = `
这次更新打磨的是 Berryon 里一个很小、但发生频率很高的瞬间：在你按下发送之前，先把 assistant 这次要怎么生成控制清楚。

**现在在输入区附近就更容易切换图片和视频模型了。** 模型选择菜单和聊天控制区的关系更顺了，所以在真正发起一次生成之前，你不用再来回找入口。

**assistant 自动帮你发起图片生成时，也会从更清晰的默认路径开始。** 当 assistant 代你触发一轮图片生成时，Berryon 现在会更一致地走图片模型默认流程，所以在你快速连续尝试不同方向时，结果会更不容易让人意外。

**放在一起看，它让 assistant 驱动的生成过程更可预期了。** 你不需要再反复猜“这次到底会用哪个模型”，可以把更多注意力放回真正的创作循环里。

- 在 assistant 输入区里更容易直接切换模型
- assistant 自动发起图片生成时，默认起点更一致
- 在发送前减少对生成模型选择的猜测成本
`;
