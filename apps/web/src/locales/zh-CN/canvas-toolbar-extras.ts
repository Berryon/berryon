/**
 * Extra floatingToolbar strings kept out of canvas.ts to respect the
 * 500-line-per-file guardrail. These are spread into floatingToolbar at
 * runtime so callers still use t("floatingToolbar.decompose") etc.
 */
export const toolbarExtras = {
  // 拆分图层
  decompose: "拆分图层",
  decomposeFreeLabel: "首次免费",
  decomposePaidLabel: "按图层计费",
  decomposing: "拆分中...",
  decomposeUnavailableGenerating: "请等待图片生成完成",
  decomposeUnavailableUploading: "请等待图片上传完成",
  decomposeFailed: "拆分失败,请重试",
  decomposeNoSubject: "图片中未检测到主体，请换一张",
  decomposeBillingAria: "了解图层拆分的计费方式",
  decomposeBillingFreeTitle: "本次成功拆分免费",
  decomposeBillingFreeDescription:
    "开始时不会冻结算力。只有成功生成图层后才会使用首次免费资格；如果失败或取消，仍然可以免费重试。",
  decomposeBillingLaterTitle: "之后每次如何计费",
  decomposeBillingTitle: "按实际生成的图层数结算",
  decomposeBillingDescription:
    "开始拆分时会暂时冻结 {{count}} 算力。完成后按实际生成的图层数计算费用：不足 {{count}} 的差额会自动退回，超过 {{count}} 的部分由 Berryon 补贴；如果失败或取消，冻结的算力会全部退回。",
  // 合并图层
  merge: "合并",
  merging: "合并中...",
  mergeFailed: "合并失败,请重试",
} as const;
