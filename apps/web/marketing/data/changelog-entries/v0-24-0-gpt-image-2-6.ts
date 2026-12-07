export const meta = {
  version: "v0.24.0",
  date: "2026-11-04",
  title: "GPT Image 2.6 is the new default image model",
  titleZh: "GPT Image 2.6 成为新的默认图像模型",
};

export const body = `
GPT Image 2.6 is now the default image model on Berryon, available on both Flare (fast iteration) and Sunburst (detailed work) through our fal provider.

**What is new.** The headline change is motion: describe a subject, a movement, and a loop, and 2.6 returns an animated GIF, such as a mascot loop, a product shot with motion, or kinetic type. GIF output takes 2–16 frames at 20–2000 ms per frame. 2.6 also renders 4K-class stills up to 3840×2160, adds markup-guided editing, and accepts up to 16 reference images for edits. The quality selector (low, medium, high) keeps the cost predictable.

**How to use it.** Open the canvas and describe the shot, or ask for a GIF loop. 2.6 exposes the same custom width/height controls as 2.5 (multiples of 16, max edge 3840 px, ratio up to 3:1). Use Flare for exploration and Sunburst when you need detail and consistency.

**Credits.** Stills cost the same as GPT Image 2.5: low 1024² is 4 credits, medium 1024² is 6, and high 3840×2160 is 28. Gesture animations bill per nine-frame block, so a 16-frame GIF costs two image-equivalents.

- GPT Image 2.6 Flare and Sunburst available, fal-backed
- Animated GIF output with frame count and per-frame timing controls
- 4K stills, markup editing, up to 16 references
- Set as the default image model for new projects and public tools
`;

export const bodyZh = `
GPT Image 2.6 现已上线并成为 Berryon 的默认图像模型，通过 fal 提供 Flare（快速迭代）和 Sunburst（精细工作）两个版本。

**有什么变化。** 2.6 支持最高 3840×2160 的 4K 级输出、对已有图片的标记式编辑、生成前更强的规划推理，以及最多 16 张参考图。质量档位（低/中/高）让成本可预期：与 GPT Image 2.5 相同的积分价格。

**怎么用。** 在画布中描述画面，或上传参考图并说明要改什么。2.6 与 2.5 一样支持自定义宽高（16 的倍数、最长边 3840、宽高比不超过 3:1）。探索方向用 Flare，需要细节和一致性用 Sunburst。

**积分。** 低质量 1024² 为 4 积分，中质量 1024² 为 6 积分，高质量 3840×2160 为 28 积分，与 GPT Image 2.5 完全一致，升级不改变预算。

- GPT Image 2.6 Flare 与 Sunburst 上线，由 fal 提供
- 4K 输出、标记编辑、规划推理、最多 16 张参考图
- 积分价格与 GPT Image 2.5 相同
- 设为新项目和公开工具的默认图像模型
`;
