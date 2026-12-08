/**
 * Extra floatingToolbar strings kept out of canvas.ts to respect the
 * 500-line-per-file guardrail. These are spread into floatingToolbar at
 * runtime so callers still use t("floatingToolbar.decompose") etc.
 */
export const toolbarExtras = {
  // 拆分图层
  decompose: "拆分图层",
  decomposePaidLabel: "按图层计费",
  decomposing: "拆分中...",
  decomposeUnavailableGenerating: "请等待图片生成完成",
  decomposeUnavailableUploading: "请等待图片上传完成",
  decomposeFailed: "拆分失败,请重试",
  decomposeNoSubject: "图片中未检测到主体，请换一张",
  decomposeBillingAria: "了解图层拆分的计费方式",
  decomposeBillingTitle: "按实际生成的图层数结算",
  decomposeBillingDescription:
    "每个图层 {{perLayer}}。开始拆分时预扣 {{reserved}}，即 {{maxLayers}} 个图层的价格。完成后按实际生成的图层数扣费，其余自动退回；如果失败或取消，预扣金额全部退回。",
  // 合并图层
  merge: "合并",
  merging: "合并中...",
  mergeFailed: "合并失败,请重试",
} as const;
