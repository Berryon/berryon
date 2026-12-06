export const meta = {
  version: "v0.25.4",
  date: "2026-08-15",
  title: "Turn a finished image into editable layers",
  titleZh: "把一张成图拆成可编辑图层",
};

export const body = `
This update gives finished images a more flexible second life: use Layerize to turn a flat composition into independently usable layers, then keep working with those pieces in Berryon.

**Split a flat image into useful visual parts.** Select an image on the canvas and run Split Layers to separate foreground elements, text, scene regions, and a reconstructed background into individual layers. You no longer have to rebuild the composition by hand before making a targeted change.

**Keep the result in the canvas.** The returned layers are placed back into the composition, so you can move, resize, hide, or remix each part as its own object while keeping the original scene as a starting point.

**Compare before you commit.** The original image stays on the canvas next to the separated layers, so you can check what was recovered, export individual transparent PNGs, and re-run the split when a first pass misses something.

Layerize makes posters, product images, references, and other finished visuals easier to take apart and keep developing instead of treating the first export as the end of the workflow.

- Split selected canvas images into transparent layers and a reconstructed background
- Continue editing each returned layer as a separate canvas object
- Try the live Layerize tool and download individual layers or the complete result
`;

export const bodyZh = `
这次更新让成图拥有更灵活的第二次创作机会：使用 Layerize 把一张平面构图拆成可以独立使用的图层，再在 Berryon 里继续处理这些部分。

**把平面图片拆成有用的视觉单元。** 在画布中选中图片并运行“拆分图层”，可以把前景主体、文字、画面区域以及重建背景分离成独立图层。不必先手动重建整张构图，就能针对某个部分继续修改。

**结果会回到画布里。** 返回的图层会放回原来的构图位置，你可以像处理其他对象一样移动、缩放、隐藏或重新组合每个部分，同时保留原始场景作为继续创作的起点。

**先对比，再决定。** 原图会留在画布中，与拆分后的图层并排展示，方便你确认哪些部分被完整找回；也可以导出单个透明 PNG，或在第一次拆分不理想时重新运行。

Layerize 让海报、产品图、参考图以及其他已经完成的视觉素材更容易被拆开、继续发展，而不是把第一次导出当作工作流的终点。

- 将画布中的图片拆分为透明图层和重建背景
- 把返回的每个图层作为独立画布对象继续编辑
- 原图与拆分结果并排保留，可导出单个透明图层或完整分层结果
`;
