export const meta = {
  version: "v0.25.22",
  date: "2026-09-18",
  title: "Build a visual system with clearer proof",
  titleZh: "搭建视觉系统，也先看真实结果",
};

export const body = `
This update makes visual work easier to continue and easier to trust: move from one brief to a connected set of assets on Canvas, and inspect real model outputs before choosing a video path.

**Build a visual system with Agent.** The Canvas Guide now shows a complete, reviewed English workflow with a fictional KIRO brand: brief once, compare product directions, refine an approved image, remove its background, and adapt it to a 3:2 banner. Selected canvas images can remain part of the next request, so the work develops from approved material instead of restarting from a blank prompt.

**Keep Agent generation aligned with the chosen model.** Agent now respects the output sizes supported by the selected image model, making model-specific requests more reliable.

**See real Seedance 2.0 outputs first.** The model page now shows two actual 15-second, 720p clips—an indoor volleyball rally and a pottery-studio take—with their prompts and direct links to the 2.5 tool and same-prompt comparison. Review motion, pacing, and subject stability before you generate.

- Build a brand visual system from one Agent brief on Canvas
- Reuse approved canvas images for refinements and format adaptations
- See two real Seedance 2.0 clips, prompts, and specs before generating
- Keep Agent image generation aligned with the selected model
`;

export const bodyZh = `
这次更新让视觉创作更容易继续，也更值得信任：在画布中从一份简报展开一套相互连接的素材，并在选择视频路径前先查看真实模型结果。

**用 Agent 搭建一套视觉系统。** Canvas Guide 现在提供完整、经审阅的英文工作流，以虚构的 KIRO 饮料品牌为例：从一次简报开始，对比产品方向，继续调整已选图片，去除背景，再适配成 3:2 横幅。选中的画布图片可以继续作为下一次请求的一部分，让创作从已确认的素材发展，而不是每次从空白提示词开始。

**让 Agent 生成设置匹配所选模型。** Agent 现在会遵循所选图像模型支持的输出尺寸，让按模型发起的生成请求更可靠。

**先看真实的 Seedance 2.0 成片。** 模型页现在展示两段实际的 15 秒、720p 视频：室内排球回合和陶艺工坊一镜，并提供对应提示词，以及前往 2.5 工具和同提示词对比页的入口。先观察运动、节奏和主体稳定性，再决定是否生成。

- 在画布中用一次 Agent 简报搭建品牌视觉系统
- 让已确认的画布图片继续用于调整和画幅适配
- 生成前查看两段真实 Seedance 2.0 视频、提示词和规格
- 让 Agent 图像生成设置与所选模型保持匹配
`;
