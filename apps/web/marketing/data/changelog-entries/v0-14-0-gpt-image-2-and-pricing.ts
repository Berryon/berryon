export const meta = {
  version: "v0.14.0",
  date: "2026-04-23",
  title: "GPT Image 2 is here — and everything just got cheaper",
  titleZh: "GPT Image 2 上线，全线下调算力消耗",
};

export const body = `
Two big shifts in one release.

**GPT Image 2 — now the default model.** OpenAI's newest image model is live, and we've wired it in as Berryon's default. It ships with custom W/H dimensions (type your own, pick from 7 preset aspect ratios, or lock the ratio while dragging), three quality tiers, and batch generation up to 4 images.

**Pricing reset across the board.** We re-did the math on every model. Single-image generation is now **20-40% cheaper**; video generation is **37-47% cheaper**. Same models, same output quality — just a better deal.

- **GPT Image 2** — default model, custom W×H, 3 quality tiers
- **Nano Banana 2 1K**: 10 → 8 credits
- **Nano Banana Pro 1K**: 20 → 12 credits
- **GPT Image 1.5 high quality**: 20-25 → 12-16 credits
- **Veo 3.1 Fast 5s**: 75 → 40 credits
- **Kling 5s**: 70 → 44 credits
- **Seedance 5s**: 40 → 22 credits
- **Inpaint / background removal**: smaller price cuts too
`;

export const bodyZh = `
这次更新里有两件大事。

**GPT Image 2 上线，成为默认模型。** OpenAI 最新一代图像模型已接入 Berryon，并设为新的默认。它支持自由输入宽高（或在 7 个比例预设里一键切换、锁定比例拖动调整）、三档质量选择、单次最多 4 张批量生成。

**全线价格下调。** 我们重新核算了每个模型的算力消耗。单图生成平均降 **20-40%**，视频生成降 **37-47%**。完全相同的模型、完全相同的产出品质 — 就是让你用得更划算。

- **GPT Image 2** — 默认模型，自定义宽高，三档质量
- **Nano Banana 2 1K**：10 → 8 算力
- **Nano Banana Pro 1K**：20 → 12 算力
- **GPT Image 1.5 高质量**：20-25 → 12-16 算力
- **Veo 3.1 Fast 5 秒**：75 → 40 算力
- **Kling 5 秒**：70 → 44 算力
- **Seedance 5 秒**：40 → 22 算力
- **局部重绘 / 背景移除**：同步小幅下调
`;
