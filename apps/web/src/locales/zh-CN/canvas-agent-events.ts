export const agentEvents = {
  role: {
    user: "你",
    assistant: "助手",
    system: "系统",
  },
  toolCall: "正在调用 {{tool}}",
  toolStatus: {
    pending: "正在执行 {{tool}}",
    dispatched: "已将 {{tool}} 发送到画布",
    success: "{{tool}} 已完成",
    error: "{{tool}} 失败",
    retry: "正在重试 {{tool}}",
  },
  groupCount: "{{label}} × {{count}}",
  media: {
    imageTitle: "生成图片",
    videoTitle: "生成视频",
    imageAlt: "Agent 生成的图片",
    videoLabel: "生成视频预览",
    addToCanvas: "添加到画布",
  },
  canvas: {
    title: "画布已更新",
    grouped: "{{action}} {{count}} 个图形 · {{runs}} 次更新",
    fallback: "{{action}} {{count}} 个图形",
    fallback_other: "{{action}} {{count}} 个图形",
    actions: {
      create: "创建",
      update: "更新",
      delete: "删除",
      move: "移动",
      select: "选中",
      arrange: "排列",
    },
  },
  confirmation: {
    title: "需要确认",
    confirm: "确认",
    cancel: "取消",
    credits: "{{credits}} 算力",
    creditRange: "{{min}}-{{max}} 算力",
  },
  error: {
    title: "Agent 错误",
    retry: "重试",
  },
  suggestion: "建议",
};
