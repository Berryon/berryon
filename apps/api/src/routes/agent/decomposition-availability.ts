import { isDesktopCloud } from "../../lib/desktop-cloud-session";
import { getGenerationExecutionEngine } from "../../lib/generation-execution-engine";
import {
  canExecuteGenerationTaskProvider,
  getGenerationTaskProvider,
} from "../../lib/image-provider-routing";
import { isSelfHostMode } from "../../lib/self-host-mode";
import { usesChineseCopy } from "./response-language";
import type { EmitActionContext } from "./tool-execution";

export function briaDecompositionUnavailable(
  ctx: Pick<
    EmitActionContext,
    "userId" | "aiService" | "userMessage" | "responseLanguage" | "currentEditRequest"
  >,
): string | undefined {
  if (isDesktopCloud()) return;
  const providerModel = "bria-ad-delayer";
  const routing = getGenerationTaskProvider({ taskType: "image_decompose", providerModel });
  if (
    (isSelfHostMode() || getGenerationExecutionEngine(ctx.userId) === "cloudflare_workflow") &&
    canExecuteGenerationTaskProvider(ctx.aiService, {
      ...routing,
      providerModel,
      taskType: "image_decompose",
    })
  )
    return;
  return usesChineseCopy({
    responseLanguage: ctx.responseLanguage,
    text: ctx.currentEditRequest ?? ctx.userMessage,
  })
    ? "Berryon 支持 Bria AD Delayer。当前环境暂时无法提交这项任务。"
    : "Berryon supports Bria AD Delayer. This environment cannot currently submit a Bria task.";
}
