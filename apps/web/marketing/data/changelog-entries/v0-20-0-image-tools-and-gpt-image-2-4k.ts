export const meta = {
  version: "v0.20.0",
  date: "2026-05-11",
  title: "Image tools, larger GPT Image 2 outputs, steadier generation feedback",
  titleZh: "图片工具、更大的 GPT Image 2 输出，以及更稳的生成反馈",
};

export const body = `
This release adds a practical utility surface and smooths out a few common generation edges.

**Berryon now includes free image tools in the browser.** You can slice long images into clean full-width parts or convert between PNG, JPG, and WebP without leaving the site. The work stays local in your browser, which makes quick prep work easier before you move assets onto the canvas.

**GPT Image 2 can reach larger output sizes more directly.** Presets now extend up to 4K, and the surrounding size flow is more predictable when you switch between presets, custom dimensions, uploads, and retries. It is easier to keep the output shape you intended instead of fighting the controls.

**Generation results explain themselves a little better.** Some blocked jobs now tell you when the provider stopped them for safety reasons, credit totals refresh more reliably as task states change, and the app can recover more gracefully from certain stale frontend update errors.

- Added a browser-based long-image slicer and format converter
- Expanded GPT Image 2 size presets up to 4K
- Improved clarity for provider-blocked generations and steadier task / credit feedback
- Reduced dead-end reload states after some stale app updates
`;

export const bodyZh = `
这次更新加入了一个很实用的新工具入口，也顺手打磨了几处常见的生成边缘体验。

**Berryon 现在内置免费的浏览器图片工具。** 你可以直接在站内把长图按完整宽度切成多段，或在 PNG、JPG、WebP 之间转换格式，不需要离开产品。处理过程留在本地浏览器里，适合在把素材放上画布前先做一轮快速整理。

**GPT Image 2 现在可以更直接地输出更大尺寸。** 预设已经扩展到 4K，尺寸相关流程在预设、自定义尺寸、上传与重试之间切换时也更稳定了。你更容易保住原本想要的输出形态，而不是反复和控件较劲。

**生成结果的反馈也更清楚了一点。** 部分被拦截的任务现在会明确说明是生成提供方的安全策略导致；任务状态变化时，额度刷新也更可靠；遇到部分前端旧版本资源错误时，应用的恢复路径也更顺一些。

- 新增浏览器内长图切分与格式转换工具
- GPT Image 2 尺寸预设扩展到 4K
- 被提供方拦截的生成反馈更清楚，任务与额度状态更稳
- 部分旧前端资源导致的卡死式刷新场景有所减少
`;
