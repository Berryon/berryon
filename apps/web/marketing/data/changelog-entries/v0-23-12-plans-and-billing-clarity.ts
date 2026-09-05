export const meta = {
  version: "v0.23.12",
  date: "2026-07-01",
  title: "Plans are easier to understand, and billing feels more settled",
  titleZh: "套餐更容易看明白了，计费流程也更稳当了一些",
};

export const body = `
This update improves a part of Berryon that tends to matter once you move beyond casual testing: understanding what your plan includes, seeing how many credits you still have available, and trusting that upgrades finish cleanly.

**Plan upgrades and return flows now feel more complete.** Berryon does a better job carrying subscription checkout back into the app, so when you return from upgrading, your access and plan state are more likely to look correct without extra backtracking.

**Credit visibility is clearer inside the workspace.** The sidebar and billing surfaces now make it easier to see your available credits, understand what is included in your current plan, and jump to the right billing action without guessing where to go next.

**Model access is also more explicit before you click.** Paid-only models can stay visible in the selector, but Berryon now signals more clearly when a model requires a higher plan, which makes the upgrade path easier to understand before you start a generation run.

- Make subscription upgrades and checkout returns feel more reliable
- Show current credits and included plan allowance more clearly in the workspace
- Make paid-model availability easier to understand before starting a run
`;

export const bodyZh = `
这次更新打磨的是 Berryon 里一个通常发生在“开始认真使用之后”的环节：你当前套餐到底包含什么、还剩多少可用 credits，以及升级完成后回到应用时，状态能不能顺顺当当地接上。

**套餐升级和支付完成后的回跳流程现在更完整了。** Berryon 现在会更稳地把订阅结账结果带回应用里，所以当你升级后回到工作区时，权限和套餐状态更容易直接显示正确，不用反复确认。

**工作区里的 credits 信息也更清楚了。** 侧边栏和计费相关界面现在更容易看出你当前可用的 credits、套餐里包含了多少额度，以及下一步该去升级还是去管理计费，不用先猜入口在哪里。

**模型权限在点击前也更明确。** 需要更高套餐的模型仍然会出现在选择器里，但 Berryon 现在会更清楚地提示哪些模型需要升级后才能使用，让你在开始生成前就更容易建立正确预期。

- 让套餐升级和支付回跳后的状态更可靠
- 在工作区里更清楚地展示当前 credits 与套餐额度
- 在开始生成前，更明确地说明哪些模型需要更高套餐
`;
