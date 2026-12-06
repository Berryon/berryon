export const meta = {
  version: "v0.17.0",
  date: "2026-04-29",
  title: "Canvas upgrades — split layers and safer uploads",
  titleZh: "画布升级 — 拆分图层与更稳的上传",
};

export const body = `
A broad pass on the parts of Berryon you touch all day.

**Split an image into editable layers.** Use **Split Layers** on a finished image to separate foreground subjects and background into individual canvas cards. Background layers are cleaned up to a usable resolution, and selected image layers can be merged back together when you want a flattened result.

**Uploads fail more gracefully.** Canvas uploads are checked for file size, type, and request rate before files finish landing in object storage. Oversized uploads and rate-limit errors now show clear messages instead of failing mysteriously.

- Split Layers action added to the canvas floating toolbar
- Merge selected image layers back into one flattened image
- Upload validation runs before presigned uploads complete
- Clearer messages for oversized and rate-limited uploads
`;

export const bodyZh = `
这次主要打磨每天都会碰到的画布体验。

**把一张图拆成可编辑图层。** 对完成的图片使用「拆分图层」，可以把主体、背景拆成独立的画布卡片。背景会自动整理到可用分辨率；选中的多张图片图层也可以再合并回一张扁平图。

**上传失败时更清楚。** 画布上传会在文件真正落进对象存储之前检查文件大小、类型和请求频率。超限和限流不再神秘失败，而是给出明确的提示。

- 画布浮动工具栏新增「拆分图层」
- 多选图片图层可以合并成一张扁平图
- 预签名上传完成前增加大小、类型与频率校验
- 超限与限流错误提供更清晰的提示
`;
