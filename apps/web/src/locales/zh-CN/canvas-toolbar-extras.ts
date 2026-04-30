/**
 * Extra floatingToolbar strings kept out of canvas.ts to respect the
 * 500-line-per-file guardrail. These are spread into floatingToolbar at
 * runtime so callers still use t("floatingToolbar.decompose") etc.
 */
export const toolbarExtras = {
  // 拆分图层
  decompose: "拆分图层",
  decomposing: "拆分中...",
  decomposeUnavailableGenerating: "请等待图片生成完成",
  decomposeUnavailableUploading: "请等待图片上传完成",
  decomposeFailed: "拆分失败,请重试",
  decomposeNoSubject: "图片中未检测到主体，请换一张",
  // 合并图层
  merge: "合并",
  merging: "合并中...",
  mergeFailed: "合并失败,请重试",
} as const;
