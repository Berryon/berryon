export const taskDetail = {
  section: {
    error: "错误",
    prompt: "Prompt",
    params: "参数",
    credits: "算力",
  },
  param: {
    model: "模型",
    quality: "质量",
    size: "尺寸",
    aspectRatio: "比例",
    refImages: "参考图",
    refImagesCount: "{{count}} 张",
  },
  credits: {
    reserved: "预留",
    status: "状态",
    state: {
      pending: "待处理",
      reserved: "已预留",
      consumed: "已扣除",
      refunded: "已退款",
      failed: "扣费异常",
    },
  },
  action: {
    copyPrompt: "复制 Prompt",
    copyError: "复制错误",
    retry: "重新生成",
    close: "关闭",
  },
  copied: "已复制",
  promptEmpty: "无 Prompt",
  errorEmpty: "无错误信息",
  labels: {
    upscale: "放大 {{factor}}",
    bgRemove: "移除背景",
    untitled: "未命名任务",
  },
  a11yTitle: "任务详情",
  a11yDescription: "查看该生成任务的 Prompt、参数和算力消耗。",
} as const;
