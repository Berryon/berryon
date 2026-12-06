export const meta = {
  version: "v0.22.0",
  date: "2026-05-18",
  title: "Faster starts from Home, more on-brand generations",
  titleZh: "从首页更快开工，生成结果更贴近品牌方向",
};

export const body = `
This release helps you get from a blank state to a usable direction faster, then keep a project visually consistent once work starts moving.

**Home is better at turning inspiration into a starting point.** New creative recipes give you ready-made prompt and settings combinations for common directions, and some of them can begin with a reference image before you even enter the canvas. The signed-out Home flow is also cleaner, so it is easier to decide what you want to make first and continue once you log in.

**Projects can now carry brand guidance with them.** You can set up a brand kit with tone, visual references, and output guidance for a canvas, then review or adjust it from inside the workspace. Berryon's agent uses that context by default when it writes generation prompts, which makes repeated outputs feel more consistent without forcing you to restate the brief every time.

- Add Home creative recipes for common image directions
- Start selected Home recipes with a reference image before opening the canvas
- Add per-project brand kit setup with richer brief fields and visual references
- Surface brand kit context in the canvas and apply it to agent-driven generation by default
`;

export const bodyZh = `
这次更新主要解决两个高频问题：如何更快从空白状态开始，以及如何在项目推进过程中让生成结果更稳定地贴近品牌方向。

**首页现在更像一个可直接开工的起点。** 新增的一组创作 recipes 会为常见方向预先带好 prompt 和参数设置，其中一部分还能在进入画布前就先带上参考图开始。未登录状态下的 Home 流程也更干净了，让你更容易先想清楚要做什么，再在登录后顺畅接续。

**项目现在也能自带品牌上下文。** 你可以为单个画布配置 brand kit，整理语气、视觉参考和输出指引，并在进入工作区后继续查看或调整。Berryon 的 agent 在生成提示词时会默认带上这份上下文，因此同一项目里的连续产出会更一致，不需要你每次都重新解释一遍 brief。

- 首页新增面向常见创作方向的 recipes
- 部分首页 recipes 支持在进入画布前先带参考图开始
- 新增按项目配置的 brand kit，支持更完整的 brief 字段和视觉参考
- 画布内可查看和调整 brand kit，上下文会默认用于 agent 驱动的生成
`;
