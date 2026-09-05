export const meta = {
  version: "v0.18.0",
  date: "2026-04-29",
  title: "Happy Horse video — longer clips, references, and video editing",
  titleZh: "Happy Horse 视频 — 更长时长、参考图、视频编辑",
};

export const body = `
Berryon's video lane just got a lot more flexible.

**Happy Horse joins the model picker.** Generate clips from text, animate a still image, or guide a shot with multiple reference images. Happy Horse supports 3-15 second durations, 16:9 / 9:16 framing, and 720p / 1080p output controls.

**Edit existing videos on the canvas.** Select a video and use the new video edit bar to send it back through Happy Horse with a fresh prompt. Add reference images when you want stronger visual direction, and keep the resulting card tied to the original video's metadata.

**Home can start with real generation settings.** The Home prompt now exposes model, aspect ratio, duration, and Happy Horse resolution controls before you create a project, so the first generation starts closer to what you intended.

- Happy Horse text-to-video, image-to-video, and reference-to-video routes
- Video edit tasks added to the queue and database model
- Resolution-aware pricing for Happy Horse generation and editing
- Video metadata now records requested duration, resolution, aspect ratio, and model
- Fixed Happy Horse duration payloads so fal receives numbers instead of strings
`;

export const bodyZh = `
Berryon 的视频能力这次更完整了。

**Happy Horse 加入模型选择器。** 可以用文字生成视频、让一张静图动起来，也可以用多张参考图约束画面。Happy Horse 支持 3-15 秒时长、16:9 / 9:16 画幅，以及 720p / 1080p 分辨率控制。

**画布上直接编辑已有视频。** 选中视频后，可以用新的视频编辑栏，把它带着新的提示词交给 Happy Horse 重新生成。需要更强视觉约束时，也可以加参考图；生成结果会保留原视频相关的参数信息。

**首页创建前也能设好生成参数。** 首页输入框现在能先选择模型、比例、时长，以及 Happy Horse 分辨率；新项目打开后的第一轮生成会更贴近你的意图。

- 新增 Happy Horse 文生视频、图生视频、参考图生视频路线
- 视频编辑任务接入队列与数据库模型
- Happy Horse 生成与编辑支持按分辨率计费
- 视频元数据记录请求时长、分辨率、画幅和模型
- 修复 Happy Horse 时长参数，确保 fal 收到数字而不是字符串
`;
