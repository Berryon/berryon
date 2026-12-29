import { getApiKeyCopy, getApiKeyNeed } from "@/lib/api-keys";
import { billingEnabled } from "@/lib/billing-display";
import { marketingTaskErrorMessage } from "@/site/lib/marketing-task-error";
import type { StudioTask } from "./studio-api";
import type { StudioLocale } from "./studio-models";

type FailedTask = Pick<StudioTask, "status" | "errorCode">;

export function describeStudioFailure(
  task: FailedTask,
  locale: StudioLocale,
  billing = billingEnabled,
): string {
  const isZh = locale === "zh-CN";
  if (billing) {
    return marketingTaskErrorMessage(task, {
      failed: isZh
        ? "本次生成未能完成，费用已自动退回。"
        : "Generation did not complete. Any reserved charge was refunded.",
      contentPolicy: isZh
        ? "内容未通过安全审核，费用已退回，请调整描述或素材重试。"
        : "Blocked by safety review. Any reserved charge was refunded.",
      cancelled: isZh
        ? "已手动取消，预扣费用已退回账户。"
        : "Cancelled. Any reserved charge was refunded.",
    });
  }
  const keyNeed = getApiKeyNeed(task.errorCode);
  if (keyNeed) return getApiKeyCopy(keyNeed).message;
  return marketingTaskErrorMessage(task, {
    failed: isZh ? "本次生成未能完成。" : "Generation did not complete.",
    contentPolicy: isZh
      ? "内容未通过模型方的安全审核，请调整描述或素材重试。"
      : "Blocked by the provider's safety review. Adjust the prompt or references.",
    cancelled: isZh ? "已手动取消。" : "Cancelled.",
  });
}
