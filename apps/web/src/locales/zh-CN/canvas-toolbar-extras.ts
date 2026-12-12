/**
 * Extra floatingToolbar strings kept out of canvas.ts to respect the
 * 500-line-per-file guardrail. These are spread into floatingToolbar at
 * runtime so callers still use t("floatingToolbar.decompose") etc.
 */
export const toolbarExtras = {
  // 拆分图层
  decompose: "拆分图层",
  decomposePerLayerUnit: "/层",
  decomposePaidLabel: "按图层计费",
  decomposing: "拆分中...",
  decomposeUnavailableGenerating: "请等待图片生成完成",
  decomposeUnavailableUploading: "请等待图片上传完成",
  decomposeFailed: "拆分失败,请重试",
  decomposeNoSubject: "图片中未检测到主体，请换一张",
  decomposeBillingAria: "了解图层拆分的计费方式",
  decomposeBillingTitle: "按实际生成的图层数结算",
  decomposeBillingDescription:
    "按实际拆出图层计费（{{perLayer}}/层，最多 {{maxLayers}} 层），未用预留自动退回。",
  // 合并图层
  merge: "合并",
  merging: "合并中...",
  mergeFailed: "合并失败,请重试",
  // 转矢量（Recraft）
  vectorize: "转矢量",
  vectorizeFailed: "转矢量失败，请重试",
  vectorizeUnavailableGenerating: "请等待图片生成完成",
  vectorizeUnavailableUploading: "请等待图片上传完成",
} as const;
