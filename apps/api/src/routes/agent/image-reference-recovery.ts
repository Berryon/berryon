export const REFERENCE_NOT_FOUND = "MODEL_REFERENCE_NOT_FOUND";
export const REFERENCE_LIMIT_EXCEEDED = "MODEL_REFERENCE_LIMIT_EXCEEDED";
export type ReferenceFailureCode = typeof REFERENCE_NOT_FOUND | typeof REFERENCE_LIMIT_EXCEEDED;

export interface ImageReferenceRecovery {
  cause: ReferenceFailureCode;
  knownResources: Set<string>;
  minimumImages: number;
  supportingResources?: Set<string>;
  guidance?: string;
  exhausted?: ReferenceFailureCode;
}

export class ImageReferenceCorrectionError extends Error {
  readonly retryable = false;
  constructor(
    readonly code: ReferenceFailureCode,
    languageText: string,
    submitted: boolean,
    detail?: string,
  ) {
    const chinese = /[\u3400-\u9fff]/.test(languageText);
    let guidance = chinese
      ? "找不到要使用的参考图片。请在画布上选中它，或重新附上图片后再发送。"
      : "I couldn’t find the reference image. Select it on the canvas or attach it again, then send your request.";
    if (code === REFERENCE_LIMIT_EXCEEDED) {
      guidance = chinese
        ? "所选模型无法使用全部参考图片。请指定要保留的图片，或选择支持这些参考图片的模型。"
        : "The selected model cannot use all the reference images. Choose which images to keep or select a model that supports them.";
    }
    if (detail) guidance = detail;
    if (submitted)
      guidance += chinese
        ? "已提交的任务可在任务中心查看。"
        : " You can check previously submitted tasks in Task Center.";
    super(guidance);
  }
}
