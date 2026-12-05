import { z } from "zod";
import type { getGenerationTaskStatuses } from "../../lib/generation-task-service";
import { isSupportedMarketingTool } from "./marketing-tool-policy";
import { validateMarketingToolImageUrl } from "./upload";

type MarketingToolTaskSummary = Awaited<ReturnType<typeof getGenerationTaskStatuses>>[number];

const toolOriginSchema = z.object({
  metadata: z.object({
    marketingTool: z.object({ toolSlug: z.string().refine(isSupportedMarketingTool) }),
  }),
});

export function serializeMarketingToolTask(task: MarketingToolTaskSummary) {
  const { requestPayload: _requestPayload, ...summary } = task;
  const origin = toolOriginSchema.safeParse(_requestPayload);
  let marketingTool: { toolSlug: string } | null = null;
  if (task.source === "marketing_tool" && task.projectId === null && origin.success) {
    const slug = origin.data.metadata.marketingTool.toolSlug;
    marketingTool = {
      toolSlug:
        slug === "seedream-5-pro-layerize" || slug === "bria-ad-delayer"
          ? "image-layer-separator"
          : slug,
    };
  }
  return {
    ...summary,
    marketingTool,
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
