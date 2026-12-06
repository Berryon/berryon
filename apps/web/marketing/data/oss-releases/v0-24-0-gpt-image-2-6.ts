export const meta = {
  version: "v0.24.0",
  date: "2026-11-04",
  title: "GPT Image 2.6 is the new default image model",
  titleZh: "GPT Image 2.6 成为新的默认图像模型",
};

export const body = `
GPT Image 2.6 is now the default image model on Berryon, available in two modes — **Flare** for fast iteration and **Sunburst** for detailed work.

**What is new.** The headline change is motion: describe a subject, a movement, and a loop, and 2.6 returns an animated GIF — mascot loops, product shots that come alive, kinetic type. GIF output takes 2–16 frames at 20–2000 ms per frame. 2.6 also renders 4K-class stills up to 3840×2160, adds markup-guided editing, and accepts up to 16 reference images for edits. The quality selector (low, medium, high) keeps output consistent across runs.

**How to use it.** Open the canvas and describe the shot, or ask for a GIF loop. 2.6 exposes the same custom width/height controls as 2.5 (multiples of 16, max edge 3840 px, ratio up to 3:1). Use Flare for exploration and Sunburst when you need detail and consistency.

- GPT Image 2.6 Flare and Sunburst available
- Animated GIF output with frame count and per-frame timing controls
- 4K stills, markup editing, up to 16 references
- Set as the default image model for new projects
`;

export const bodyZh = `
GPT Image 2.6 现已上线并成为 Berryon 的默认图像模型，提供 **Flare**（快速迭代）和 **Sunburst**（精细工作）两种模式。

**有什么变化。** 这次最醒目的是动态能力：描述主体、动作和循环方式，2.6 会返回一段动态 GIF — 吉祥物循环、会动的产品图、动态字体都可以。GIF 输出支持 2–16 帧，每帧 20–2000 ms。2.6 同时支持最高 3840×2160 的 4K 级静图、对已有图片的标记式编辑，以及最多 16 张参考图。质量档位（低/中/高）让多次生成之间的输出更一致。

**怎么用。** 在画布中描述画面，或直接要求一个 GIF 循环。2.6 与 2.5 一样支持自定义宽高（16 的倍数、最长边 3840、宽高比不超过 3:1）。探索方向用 Flare，需要细节和一致性用 Sunburst。

- GPT Image 2.6 Flare 与 Sunburst 上线
- 支持动态 GIF 输出，可控制帧数与每帧时长
- 4K 输出、标记编辑、最多 16 张参考图
- 设为新项目的默认图像模型
`;
