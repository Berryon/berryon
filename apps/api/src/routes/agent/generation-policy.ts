import { ERROR_CODES } from "@repo/shared";
import type { ToolExecutionStatus } from "./emit-action";
import { type CopyLanguageHint, chineseCopyFor } from "./response-language";

export function isGenerationPolicyBlock(status: ToolExecutionStatus) {
  return status.status === "error" && status.errorCode === ERROR_CODES.GENERATION_CONTENT_BLOCKED;
}

// A rejection is terminal for the current request. Never give the model another
// opportunity to rephrase it, or report that an earlier accepted task was cancelled.
export function generationPolicyNotice(language: CopyLanguageHint, submitted: boolean) {
  if (chineseCopyFor(language))
    return submitted
      ? "部分请求未通过内容审核，本轮已停止提交。已提交的任务可在画布上查看。"
      : "这次请求未通过内容审核，生成任务未提交。";
  return submitted
    ? "Part of this request was blocked by the content policy. Submission stopped. Check the canvas for tasks already submitted."
    : "The content policy blocked this request. No generation task was submitted.";
}
