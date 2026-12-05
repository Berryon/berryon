export const meta = {
  version: "v0.19.1",
  date: "2026-05-07",
  title: "Faster app startup, steadier image ratios",
  titleZh: "启动更快，图片比例更稳",
};

export const body = `
This is a small quality release focused on speed and predictability.

**The app gets out of the way faster.** More of Berryon's low-frequency surfaces now load on demand, so the authenticated workspace opens with less startup weight. That means a lighter first load before you get into actual canvas work.

**GPT Image 2 keeps the ratio you picked more reliably.** When moving between uploads, edits, and generation flows, more portrait, landscape, and ultrawide presets now carry through correctly instead of snapping back to a fallback size.

**Account menus are a little clearer.** Privacy Policy and Terms are now available directly from the account menus, so those pages are easier to reach from inside the product.

- Reduced app-shell startup cost so Home, Projects, and other common surfaces load with less overhead
- Preserved more GPT Image 2 aspect-ratio presets, including 4:5, 5:4, and 21:9
- Added direct Privacy and Terms links to account menus
`;

export const bodyZh = `
这是一次很小的质量更新，重点放在速度和可预期性上。

**应用更快进入正题。** Berryon 里一些低频界面现在按需加载，登录后的工作区启动负担更轻，首屏进入实际创作前会更干脆。

**GPT Image 2 对比例预设的保留更稳定。** 在上传、编辑和生成之间来回切换时，更多竖图、横图和超宽比例预设都能正确延续，不会轻易退回默认尺寸。

**账号菜单更清楚了一点。** 隐私政策和服务条款现在可以直接从账号菜单进入，在产品内查找这些页面更方便。

- 降低应用壳启动开销，让 Home、Projects 等常用界面进入更轻快
- 保留更多 GPT Image 2 比例预设，包括 4:5、5:4 和 21:9
- 在账号菜单中加入隐私政策与服务条款直达入口
`;
