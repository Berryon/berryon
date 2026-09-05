export const meta = {
  version: "v0.25.13",
  date: "2026-09-04",
  title: "Turn source images into working creative assets",
  titleZh: "把源图变成可继续使用的创作素材",
};

export const body = `
This update adds two focused ways to move from an image to something you can use: build a sprite atlas from ordered frames in the browser, or turn a source photo into a restrained cut-paper collage in Berryon.

**Pack animation frames without leaving your browser.** Sprite Sheet Maker lets you upload PNG, JPG, or WebP frames, reorder them, preview the loop, choose a grid or strip layout, and export a transparent PNG atlas with JSON coordinates. Your files stay in the browser while the sheet is built.

**Reduce a photo to a clear visual direction.** Cut Paper Collage Maker keeps a few recognizable shapes, sampled color, paper texture, and generous negative space, giving you a focused starting point for a new visual treatment. Upload an image you own or have permission to edit, then continue with the result in Berryon's canvas.

**Keep canvas operations easier to follow.** Background removal now shows its working state immediately, and choosing a generated result keeps the canvas ready for panning while you add it as a reference.

Together, these improvements make it easier to turn source material into an organized asset, a visual direction, or the next step on your canvas.

- Build transparent PNG sprite sheets and export frame coordinates as JSON
- Reorder frames, preview animation, and choose grid or strip layouts
- Turn one permitted source photo into a minimalist cut-paper collage
- See immediate progress during background removal and keep panning after selecting results
`;

export const bodyZh = `
这次更新提供了两种把图片推进为可用素材的方式：在浏览器中把有序帧打包成精灵图集，或在 Berryon 中把源照片转成克制的剪纸拼贴方向。

**不离开浏览器，整理动画帧。** Sprite Sheet Maker 支持上传 PNG、JPG 或 WebP 帧，重新排序，预览动画循环，选择网格或横纵条带布局，并导出透明 PNG 图集和包含帧坐标的 JSON。图像会留在浏览器中处理，不必先上传。

**把照片收束成清晰的视觉方向。** Cut Paper Collage Maker 会保留少量可辨认的形状、来自原图的色彩、纸张纹理和大量留白，为新的视觉处理提供更聚焦的起点。上传自己拥有或获准编辑的图片，再把结果带回 Berryon 画布继续使用。

**让画布操作更容易跟进。** 移除背景会在开始时立即显示进行中状态；选择生成结果并把它添加为参考图时，画布也会继续保持可平移。

这些改进让你更容易把源素材变成有序的资源、明确的视觉方向，或画布中的下一步工作。

- 构建透明 PNG 精灵图集，并导出 JSON 帧坐标
- 重新排列帧、预览动画，并选择网格或条带布局
- 把一张获准使用的源照片转成极简剪纸拼贴
- 移除背景时立即看到进度，选择结果后仍可平移画布
`;
