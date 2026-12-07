export const meta = {
  version: "v0.25.23",
  date: "2026-09-21",
  title: "Turn finished images into editable starting points",
  titleZh: "把完成图片变成可继续编辑的起点",
};

export const body = `
This update gives finished images two more ways to keep moving: recover useful structure from a flattened ad, or turn visible details into an editable prompt.

**Separate an ad into working layers.** Bria AD Delayer is now available in the image layer separator for flattened ad creatives. Inspect products, backgrounds, detected text, and simple design shapes in an interactive preview, edit what the model recognized, and continue the result in Canvas.

**Turn an image into a prompt you can change.** Image to Prompt separates visible observations from creative inference, then gives you an editable prompt draft. Copy it or send it into Canvas as a starting point. The draft does not claim to recover the original hidden prompt.

**Use model pages as production guides.** Model pages now combine real examples, practical workflows, supported settings, and an in-page tryout for supported image and video models. Shared generators keep the available controls aligned with the selected model, so it is easier to compare a direction and start a run from the same place.

- Rework flattened ads as inspectable layers
- Edit recognized text and design elements before continuing in Canvas
- Turn a reference image into an editable prompt draft
- Review model examples, workflow guidance, and available controls before generating
`;

export const bodyZh = `
这次更新让完成的图片有两种更自然的继续方式：从广告平图中找回可用结构，或把可见细节转成可编辑提示词。

**把广告平图拆成可工作的图层。** Bria AD Delayer 现在加入图片分层工具，适合已经合成的广告素材。你可以在交互预览中检查商品、背景、识别出的文字和简单设计形状，修改模型识别出的内容，再把结果带入画布继续编辑。

**把图片变成可以修改的提示词。** “图片转提示词”会把可见事实和创作推断分开呈现，并生成一份可编辑的提示词草稿。你可以复制它，或直接带入画布继续创作；它不会假装恢复图片背后的原始隐藏提示词。

**模型页现在可以当制作指南用。** 模型页现在把真实示例、适用场景、工作流、支持的参数和页面内试用放在一起。共享生成器会根据所选模型显示对应控件，让你更容易比较方向，并从同一个页面开始生成。

- 把完成的广告平图拆成可检查的图层
- 修改识别出的文字和设计元素，再带入画布
- 把参考图片转成可编辑提示词草稿
- 生成前查看模型示例、工作流和可用设置
`;
