export const meta = {
  version: "v0.21.0",
  date: "2026-05-12",
  title: "Explore publishing — share work publicly without breaking your flow",
  titleZh: "Explore 发布上线 — 不打断创作流程地公开分享作品",
};

export const body = `
This release opens up a more public side of Berryon while keeping the canvas context intact.

**Publish finished work from the task center.** You can now pick generated images or videos, give the post a title and description, choose whether prompts or references stay visible, and publish straight to Explore without bouncing through a separate admin-like flow.

**Explore is now a real place to discover work.** Public pieces appear in a browsable feed on Home and for signed-out visitors, with dedicated detail pages that make it easier to inspect a piece, preview every asset, and understand how it was made when the creator chooses to share that context.

**A few trust-building edges got smoother too.** Publishing no longer kicks you out of the canvas, and failed generation tasks refund credits more reliably instead of leaving the balance in a confusing state.

- Publish selected image and video results directly from the task center
- Control prompt visibility, reference visibility, and remix permission per post
- Browse public work from Home and open each piece in a dedicated Explore detail view
- Keep the canvas open after publishing, with steadier refunds for failed tasks
`;

export const bodyZh = `
这次更新把 Berryon 更公开的一面真正打开了，同时尽量不打断画布里的创作节奏。

**可以直接从任务中心发布成品。** 现在你可以选中生成出来的图片或视频，填写公开标题和描述，决定 prompt 与参考图是否对外可见，然后直接发布到 Explore，不需要绕进一个像后台一样的额外流程。

**Explore 也终于成了一个可以逛的地方。** 公开作品现在会出现在 Home 和未登录访客都能看到的浏览流里；每个作品还有独立详情页，方便查看整组素材、预览具体结果，并在创作者愿意公开时理解它大概是怎么做出来的。

**几处影响信任感的边缘体验也顺了一些。** 发布后不会再把你从画布里踢出去；生成任务失败时，算力退款也更可靠，不容易让余额状态显得含糊。

- 支持从任务中心直接发布选中的图片或视频结果
- 每条作品可单独控制 prompt 可见性、参考图可见性与是否允许 remix
- 可在 Home 浏览公开作品，并进入独立 Explore 详情页查看
- 发布后保留在当前画布，失败任务的算力退款更稳定
`;
