export const meta = {
  version: "v0.19.0",
  date: "2026-05-03",
  title: "Workspace polish — better video controls, closer assets, clearer updates",
  titleZh: "工作区打磨 — 视频控制更顺、素材更近、更新更清楚",
};

export const body = `
This release tightens the everyday Berryon workspace after the Happy Horse launch.

**Video settings are easier to control.** Seedance 2.0 and Seedance 2.0 Fast are now available for video generation, and duration controls across Home and the canvas use sliders instead of dropdowns. It is faster to choose the exact clip length you want without reopening menus.

**Assets are closer to the canvas.** The asset library now opens directly from the Home sidebar, and its sidebar item shows an active state while the library is open. Prompt assets also have a picker in the generation surface, so saved prompts can be reused without leaving the current flow.

**The app can tell you when a fresh version is available.** Berryon now checks a lightweight build manifest and shows a reload prompt when a newer frontend has shipped, with cache headers set up for short-lived static serving.

- CDN media transformations are used for thumbnails and preview surfaces where smaller images are enough
- Static assets are served with short-lived cache headers
- The sidebar makes the asset library state visible at a glance
`;

export const bodyZh = `
这次主要是 Happy Horse 上线后的工作区体验打磨。

**视频参数更好调了。** Seedance 2.0 和 Seedance 2.0 Fast 已加入视频生成；首页和画布里的视频时长控件也统一改成滑杆，不用反复打开下拉菜单，就能更快选到想要的片段长度。

**资产库离画布更近。** 现在可以从首页侧边栏直接打开资产库；资产库弹窗打开时，侧边栏里的「资产库」也会进入选中态。生成输入区也加入了 Prompt 资产选择器，可以把保存过的提示词直接带回当前创作流程。

**前端有新版本时会提醒。** Berryon 现在会检查轻量的构建版本文件；当线上前端有新版本时，会提示用户重新加载。静态资源也加上了短缓存头，为后续更稳定的发布流程打基础。

- 缩略图和预览场景开始使用 CDN 媒体转换，减少不必要的大图加载
- 静态资源使用短缓存头，加载更轻
- 侧边栏可以一眼看到资产库的打开状态
`;
