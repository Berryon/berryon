export const meta = {
  version: "v0.14.0",
  date: "2026-04-23",
  title: "GPT Image 2 is here — and it is the new default image model",
  titleZh: "GPT Image 2 上线，成为新的默认图像模型",
};

export const body = `
This release changes the default generation path on the canvas.

**GPT Image 2 is now the default model.** OpenAI's newest image model is wired in as Berryon's starting point for new projects. It ships with custom width and height controls (type your own values, pick from seven preset aspect ratios, or lock the ratio while dragging), three quality tiers, and batch generation of up to four images in a single run.

**Edits inherit your choices.** The size, ratio, and quality you picked for an image carry through to inpainting and background removal, so a follow-up edit lands on the same canvas footprint instead of snapping back to a default.

- **GPT Image 2** — default model, custom W×H, three quality tiers
- Seven preset aspect ratios with ratio lock while dragging
- Batch generation up to four images per run
- Inpainting and background removal inherit the source image's size and quality
`;

export const bodyZh = `
这次更新改变了画布上默认的生成路径。

**GPT Image 2 成为默认模型。** OpenAI 最新一代图像模型已接入 Berryon，并设为新项目的默认起点。它支持自由输入宽高（自己填数值、在 7 个比例预设里一键切换，或锁定比例拖动调整）、三档质量选择，以及单次最多 4 张的批量生成。

**编辑会继承你的选择。** 你为某张图设定的尺寸、比例和质量会延续到局部重绘与背景移除，后续修改会落在同一块画布区域，而不是退回默认值。

- **GPT Image 2** — 默认模型，自定义宽高，三档质量
- 7 个比例预设，拖动时可锁定比例
- 单次最多批量生成 4 张
- 局部重绘与背景移除继承原图尺寸与质量
`;
