export const meta = {
  version: "v0.17.0",
  date: "2026-04-29",
  title: "Canvas upgrades — split layers, safer uploads, cleaner billing",
  titleZh: "画布升级 — 拆分图层、更稳上传、更清晰计费",
};

export const body = `
A broad pass on the parts of Berryon you touch all day.

**Split an image into editable layers.** Use **Split Layers** on a finished image to separate foreground subjects and background into individual canvas cards. Background layers are cleaned up to a usable resolution, and selected image layers can be merged back together when you want a flattened result.

**Storage is now visible and enforced.** Canvas uploads and asset-library storage are tracked separately, with a new Storage tab in Settings and stricter upload checks before files land in R2. Oversized uploads and rate-limit errors now show friendlier messages instead of failing mysteriously.

**Top-ups feel less like a detour.** Checkout now returns you to Home or the canvas, shows a short success celebration, and refreshes your balance. The Billing tab also has a manual refresh control for the rare case where Stripe confirmation takes a few seconds.

- Split Layers action added to the canvas floating toolbar
- Merge selected image layers back into one flattened image
- Storage tab added to Settings with canvas and library usage
- Upload quota and rate-limit checks now happen before presigned uploads complete
- GBP pay-as-you-go packages and recharge dialog copy were cleaned up
- Signup and referral rewards now have stronger abuse guards behind the scenes
`;

export const bodyZh = `
这次主要打磨每天都会碰到的画布体验。

**把一张图拆成可编辑图层。** 对完成的图片使用「拆分图层」，可以把主体、背景拆成独立的画布卡片。背景会自动整理到可用分辨率；选中的多张图片图层也可以再合并回一张扁平图。

**存储用量变得可见，也更稳。** 画布上传和素材库容量分开统计，设置里新增了「存储」标签页；文件真正进 R2 之前会做容量、频率和文件大小校验。超限和限流不再神秘失败，而是给出更明确的提示。

**充值不再像离开创作过程。** Stripe 支付成功后会回到首页或原画布，给一个短暂的成功反馈，并刷新余额。计费页也加了手动刷新按钮，应对极少数 Stripe 确认慢几秒的情况。

- 画布浮动工具栏新增「拆分图层」
- 多选图片图层可以合并成一张扁平图
- 设置里新增「存储」标签页，展示画布与素材库用量
- 预签名上传前增加容量、频率和文件大小校验
- GBP 按量付费套餐和充值弹窗文案完成打磨
- 注册奖励与邀请奖励增加更严格的防滥用保护
`;
