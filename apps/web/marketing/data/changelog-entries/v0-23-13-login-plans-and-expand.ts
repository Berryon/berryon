export const meta = {
  version: "v0.23.13",
  date: "2026-07-04",
  title:
    "Signing in is smoother, plan choices are clearer, and image expand feels more predictable",
  titleZh: "登录更顺了，套餐选择更清楚了，扩图体验也更可预期了",
};

export const body = `
This update improves a few moments that tend to interrupt momentum: getting back into Berryon, understanding which models you can use before you start, and feeling confident about what an image expand run will cost.

**Email sign-in now stays inside the product flow.** Instead of bouncing out through a magic link, Berryon now sends a verification code that you can enter directly in the app, which makes login feel faster and easier to finish on the device you are already using.

**Model access is easier to understand before you click.** Standard and Premium access are framed more clearly, and when a model needs a paid plan, Berryon now does a better job pointing you straight into the right upgrade path instead of leaving that next step ambiguous.

**Image expand is also more predictable when you push into larger compositions.** Expand runs now follow a more direct path, and the credit cost scales with the size you ask for, so larger outpaints are easier to reason about before you commit.

- Sign in with an in-app verification code instead of relying on an email link
- Make Standard vs Premium model access easier to understand from the selector
- Make image expand behavior and credit expectations feel more consistent at larger sizes
`;

export const bodyZh = `
这次更新打磨的是几个最容易打断创作节奏的瞬间：重新登录 Berryon、在开始生成前看懂哪些模型现在能用，以及在做扩图时更容易预判这次操作会花多少 credits。

**邮箱登录现在会更完整地留在产品流程里。** Berryon 不再主要依赖 magic link 跳转，而是会发送验证码，让你直接在应用里完成输入和登录，所以在你当前正在使用的设备上，这个过程会更快，也更容易顺着做完。

**模型权限在点击前也更容易看懂。** Standard 和 Premium 的区分现在更清楚了；如果某个模型需要付费套餐，Berryon 也会更直接地把你带到合适的升级路径，而不是让下一步显得含糊。

**当你把画面扩到更大的构图时，扩图体验也更可预期。** 扩图请求现在会走更直接的处理路径，而 credits 消耗也会按照你实际请求的输出尺寸来变化，所以在提交更大范围的 outpaint 之前，更容易先建立正确预期。

- 用站内验证码完成邮箱登录，而不是依赖邮件链接跳转
- 在模型选择器里更清楚地区分 Standard 与 Premium 权限
- 让大尺寸扩图时的行为和 credits 预期更一致
`;
