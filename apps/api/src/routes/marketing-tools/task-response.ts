import type { getGenerationTaskStatuses } from "../../lib/generation-task-service";
import { validateMarketingToolImageUrl } from "./upload";

type MarketingToolTaskSummary = Awaited<ReturnType<typeof getGenerationTaskStatuses>>[number];

export function serializeMarketingToolTask(task: MarketingToolTaskSummary) {
  const { requestPayload: _requestPayload, ...summary } = task;
  return {
    ...summary,
    queuePosition: null,
    etaSeconds: null,
  };
}

export async function validateMarketingToolUrls(input: {
  urls: string[] | undefined;
  r2Service: Parameters<typeof validateMarketingToolImageUrl>[0]["r2Service"];
  userId: string;
}) {
  for (const url of input.urls ?? []) {
    const error = await validateMarketingToolImageUrl({
      r2Service: input.r2Service,
      url,
      userId: input.userId,
    });
    if (error) return error;
  }

  return null;
}
