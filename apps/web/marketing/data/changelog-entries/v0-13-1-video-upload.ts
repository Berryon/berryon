export const meta = {
  version: "v0.13.1",
  date: "2026-04-21",
  title: "Drop videos straight onto the canvas",
  titleZh: "本地视频直接拖进画布",
};

export const body = `
- Drag or paste local video files anywhere on the canvas and they upload in the background
- A frosted-glass overlay shows progress while uploading, then swaps in the final video in place
- Floating toolbars stay hidden during upload so you don't act on a half-loaded shape
`;

export const bodyZh = `
- 支持拖拽、粘贴本地视频文件到画布，后台自动上传
- 上传过程显示毛玻璃遮罩和进度，完成后就地替换
- 上传中自动隐藏浮动工具栏，避免误操作
`;
