export const brandSetup = {
  loading: "正在加载 Brand Kit...",
  invalid: "请补全必要的 Brand Kit 字段，并确认颜色格式有效。",
  eyebrow: "Brand Kit 设置",
  enterCanvas: "进入画布",
  sections: {
    identity: "品牌身份",
    visual: "视觉方向",
    system: "颜色与字体",
    constraints: "使用规则",
  },
  fields: {
    name: "品牌名称",
    positioning: "品牌定位",
    audience: "目标受众",
    keywords: "视觉关键词，每行一个",
    styleSummary: "风格总结",
    primaryColor: "主色 hex",
    secondaryColor: "辅色 hex",
    typography: "字体气质",
    mustUse: "必须遵守项，每行一个",
    avoid: "禁用项，每行一个",
    promptPrefix: "Prompt 前缀",
    referenceStrategy: "参考图策略",
  },
  agent: {
    title: "Setup Agent",
    description:
      "我会帮你把这些字段整理成稳定的 prompt 前缀和参考图策略。第一版只提供摘要建议，结构化字段仍由你确认。",
    applySummary: "生成建议摘要",
  },
  drawer: {
    title: "Brand Kit",
    description: "编辑绑定在这个项目上的品牌规范，它会跟随整张画布。",
    fallbackName: "Brand Kit",
    agentSection: "Agent 摘要",
    cancel: "取消",
    save: "保存",
    saveSuccess: "Brand Kit 已保存",
  },
  chat: {
    contextStrip: "正在使用 Brand Kit：{{brandName}}",
  },
};
