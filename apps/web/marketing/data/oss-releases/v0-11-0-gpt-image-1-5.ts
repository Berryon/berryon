export const meta = {
  version: "v0.11.0",
  date: "2026-04-15",
  title: "GPT Image 1.5 and per-image quality settings",
  titleZh: "GPT Image 1.5 与按图质量选择",
};

export const body = `
- **GPT Image 1.5** added to the model selector
- Quality × aspect ratio matrix — pick a quality tier independently of size
- Quality setting threaded end-to-end from UI through to the shape meta
- Usage tab in Settings rebuilt with a sticky-header table and pinned pagination
`;

export const bodyZh = `
- 模型选择器新增 **GPT Image 1.5**
- 质量 × 宽高比二维矩阵 — 独立于尺寸选择质量档
- 质量参数贯穿 UI、生成、shape 元数据全链路
- 设置中的「使用记录」Tab 重做，支持粘性表头与底部分页
`;
