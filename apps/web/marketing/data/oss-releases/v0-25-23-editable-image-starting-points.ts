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

**Keep the layers and the prompt connected.** Text and design elements you correct during separation carry into the prompt draft, so a rebuilt composition starts with the same vocabulary you just reviewed.

- Rework flattened ads as inspectable layers
- Edit recognized text and design elements before continuing in Canvas
- Turn a reference image into an editable prompt draft
- Carry corrected layer details into the next prompt
`;

export const bodyZh = `
这次更新让完成的图片有两种更自然的继续方式：从广告平图中找回可用结构，或把可见细节转成可编辑提示词。

**把广告平图拆成可工作的图层。** Bria AD Delayer 现在加入图片分层工具，适合已经合成的广告素材。你可以在交互预览中检查商品、背景、识别出的文字和简单设计形状，修改模型识别出的内容，再把结果带入画布继续编辑。

**把图片变成可以修改的提示词。** 「图片转提示词」会把可见事实和创作推断分开呈现，并生成一份可编辑的提示词草稿。你可以复制它，或直接带入画布继续创作；它不会假装恢复图片背后的原始隐藏提示词。

**让图层和提示词保持对应。** 你在分层过程中修正过的文字和设计元素，会继续进入提示词草稿，重新组织构图时可以直接沿用刚才确认过的描述。

- 把完成的广告平图拆成可检查的图层
- 修改识别出的文字和设计元素，再带入画布
- 把参考图片转成可编辑提示词草稿
- 让修正后的图层信息进入下一份提示词
`;
