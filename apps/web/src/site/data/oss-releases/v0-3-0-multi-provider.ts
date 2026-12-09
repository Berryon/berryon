export const meta = {
  version: "v0.3.0",
  date: "2026-02-26",
  title: "Multi-provider architecture",
  titleZh: "多供应商架构",
};

export const body = `
- Shared model config registry: capabilities declared once, surfaced everywhere (UI, validation, generation)
- Added **SeedDream 4.5** and **Nano Banana 2** alongside existing models
- Generation parameters now inherit from the selected image shape, so follow-up prompts reuse the same settings
`;

export const bodyZh = `
- 统一的模型能力注册表：一处声明，到处使用（UI、校验、生成）
- 新接入 **SeedDream 4.5** 和 **Nano Banana 2**
- 生成参数自动从选中的图片继承，接续创作更顺手
`;
