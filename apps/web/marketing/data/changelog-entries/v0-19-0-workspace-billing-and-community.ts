export const meta = {
  version: "v0.19.0",
  date: "2026-05-03",
  title: "Workspace polish — better video controls, assets, billing, and updates",
  titleZh: "工作区打磨 — 更好的视频控制、资产、计费与更新提示",
};

export const body = `
This release tightens the everyday Berryon workspace after the Happy Horse launch.

**Video settings are easier to control.** Seedance 2.0 and Seedance 2.0 Fast are now available for video generation, and duration controls across Home and the canvas use sliders instead of dropdowns. It is faster to choose the exact clip length you want without reopening menus.

**Assets are closer to the canvas.** The asset library now opens directly from the Home sidebar, and its sidebar item shows an active state while the library is open. Prompt assets also have a picker in the generation surface, so saved prompts can be reused without leaving the current flow.

**Billing behaves more like part of the product.** Checkout cancellation returns to the page you came from instead of sending you to Pricing, successful top-ups show a short celebration, and purchase history now focuses on completed orders. The Billing tab also links out to Stripe's customer portal for invoices and payment management.

**The app can tell you when a fresh version is available.** Berryon now checks a lightweight build manifest and shows a reload prompt when a newer frontend has shipped, with cache headers set up for short-lived static serving.

- CDN media transformations are used for thumbnails and preview surfaces where smaller images are enough
- Stripe Checkout can use dynamic payment methods where Stripe supports them
- Signup bonus grants are now issued on user creation with stronger backend safeguards
- The sidebar now includes a lightweight community entry: Discord for English users and Feishu for Chinese users
`;

export const bodyZh = `
这次主要是 Happy Horse 上线后的工作区体验打磨。

**视频参数更好调了。** Seedance 2.0 和 Seedance 2.0 Fast 已加入视频生成；首页和画布里的视频时长控件也统一改成滑杆，不用反复打开下拉菜单，就能更快选到想要的片段长度。

**资产库离画布更近。** 现在可以从首页侧边栏直接打开资产库；资产库弹窗打开时，侧边栏里的「资产库」也会进入选中态。生成输入区也加入了 Prompt 资产选择器，可以把保存过的提示词直接带回当前创作流程。

**计费更像产品内的一部分。** Stripe Checkout 取消后会回到原来的页面，不再跳去 Pricing；充值成功后会给一个短暂的庆祝反馈；购买记录也只展示已完成订单。计费页现在还提供 Stripe 客户门户入口，方便查看发票和管理付款方式。

**前端有新版本时会提醒。** Berryon 现在会检查轻量的构建版本文件；当线上前端有新版本时，会提示用户重新加载。静态资源也加上了短缓存头，为后续更稳定的发布流程打基础。

- 缩略图和预览场景开始使用 CDN 媒体转换，减少不必要的大图加载
- Stripe Checkout 支持 Stripe 提供的动态付款方式
- 新用户注册奖励改为在用户创建时发放，并增加后端防护
- 侧边栏新增轻量社群入口：英文环境进入 Discord，中文环境进入飞书
`;
