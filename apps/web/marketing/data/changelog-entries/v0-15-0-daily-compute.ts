export const meta = {
  version: "v0.15.0",
  date: "2026-04-23",
  title: "Daily compute — free credits that refresh every day",
  titleZh: "每日算力 — 每天自动刷新的免费算力",
};

export const body = `
Your compute is now split into two pools.

**Daily compute.** Every day you get a fresh allowance at local midnight — use it or lose it. Pick a model, generate freely within today's quota, wake up tomorrow with a new batch. No need to worry about pacing yourself.

**Permanent compute.** Purchased credits, signup bonus, referral rewards — all pooled here, **never expires**. Your money stays your money.

When you generate something, we deduct from daily first, then dip into permanent only if needed. Failed tasks are refunded automatically back to the pool they came from.

- Account settings now includes a **Timezone** picker (auto-detected on first login) — determines when your daily resets
- Billing tab shows both pools with a live countdown to reset
- Header tooltip + sidebar show the split at a glance
- Full audit trail: every grant, expire, spend, and refund is tracked
`;

export const bodyZh = `
现在算力分成了两个池子。

**每日算力。** 每天本地时间 0 点自动刷新一批，当天没用完就会清零，第二天重新发。放心用，不用算计。

**永久算力。** 购买的算力、注册奖励、邀请奖励 — 都归到这里，**永不过期**。花钱买的永远是你的。

生成时优先扣每日算力，不够再动用永久算力。任务失败会自动按原来的来源退回对应池子。

- 账号设置里新增**时区**选择器（首次登录自动检测）— 决定每日算力的重置时间
- 账单页面显示两个池子的余额，带实时重置倒计时
- 顶栏 tooltip、侧边栏一眼看到拆分详情
- 完整流水追溯：每一次发放、过期、消费、退款都可查
`;
