export const common = {
  languageSwitcher: {
    label: "语言",
    options: {
      en: "EN",
      "zh-CN": "中文",
    },
  },
  themeToggle: {
    label: "主题",
    triggerLabel: "主题：{{theme}}",
    systemHint: "{{theme}}",
    options: {
      light: "浅色",
      dark: "深色",
      system: "跟随系统",
    },
  },
  actions: {
    getStarted: "开始使用",
    signIn: "登录",
    goToApp: "进入应用",
    backToHome: "返回首页",
    purchase: "购买",
    subscribe: "订阅",
    processing: "处理中...",
    currentPlan: "当前方案",
  },
  status: {
    loading: "加载中...",
    connecting: "连接中...",
    sending: "发送中...",
    checkingAccess: "检查访问权限中...",
  },
  errors: {
    unexpected: "发生了意外错误",
    checkoutFailed: "结算失败",
    userDataFailed: "获取用户数据失败",
  },
  errorBoundary: {
    title: "页面出现错误",
    reload: "重新加载页面",
  },
  feedback: {
    send: "发送反馈",
    thanksTitle: "感谢你的反馈！",
    thanksDescription: "我们非常重视你的意见。",
    description: "帮助我们改进 Berryon。Bug 反馈、功能建议和一般意见都欢迎。",
    type: "类型",
    message: "内容",
    messagePlaceholder: "详细描述你的反馈...",
    messageTooShort: "反馈内容至少需要 10 个字符",
    cancel: "取消",
    submitting: "提交中...",
    submit: "提交反馈",
    submitFailed: "提交反馈失败",
    types: {
      bug: "Bug 反馈",
      feature: "功能建议",
      general: "一般反馈",
    },
  },
  legal: {
    privacy: "隐私政策",
    terms: "服务条款",
  },
} as const;
