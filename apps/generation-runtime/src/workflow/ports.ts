import { ServiceBindingInputPreparer } from "../adapters/media/input-preparer";
import { ServiceBindingMaterializer } from "../adapters/media/materializer";
import { createOutputModerationPort } from "../adapters/moderation/output-moderation";
import { PostgresWorkflowSettlement } from "../adapters/postgres/settlement";
import { PostgresWorkflowStore } from "../adapters/postgres/store";
import { createProviderRouter } from "../adapters/provider-router";
import { createApimartWebhookUrl } from "../callbacks/apimart";
import { createFalWebhookUrl } from "../callbacks/fal";
import type { RuntimeEnv } from "../runtime-env";
import type { GenerationWorkflowPorts } from "./contracts";

export function createGenerationWorkflowPorts(env: RuntimeEnv): GenerationWorkflowPorts {
  if (!env.HYPERDRIVE?.connectionString) {
    throw new Error("Hyperdrive connection string is required by the generation runtime");
  }
  if (!env.MEDIA_CDN_BASE_URL?.trim()) {
    throw new Error("MEDIA_CDN_BASE_URL is required by the generation runtime");
  }

  return {
    inputPreparer: new ServiceBindingInputPreparer(env.MEDIA_PROCESSOR, env.MEDIA_CDN_BASE_URL),
    store: new PostgresWorkflowStore(env.HYPERDRIVE.connectionString),
    provider: createProviderRouter({
      falApiKey: env.FAL_KEY,
      falWebhookUrl: env.FAL_WEBHOOK_BASE_URL
        ? (input) =>
            createFalWebhookUrl(
              env.FAL_WEBHOOK_BASE_URL!,
              env.GENERATION_RUNTIME_SERVICE_TOKEN,
              input,
            )
        : undefined,
      apimartApiKey: env.APIMART_API_KEY,
      apimartWebhookUrl: env.APIMART_WEBHOOK_BASE_URL
        ? (input) =>
            createApimartWebhookUrl(
              env.APIMART_WEBHOOK_BASE_URL!,
              env.GENERATION_RUNTIME_SERVICE_TOKEN,
              input,
            )
        : undefined,
    }),
    materializer: new ServiceBindingMaterializer(env.MEDIA_PROCESSOR, env.MEDIA_CDN_BASE_URL),
    outputModeration: createOutputModerationPort(env),
    settlement: new PostgresWorkflowSettlement(env.HYPERDRIVE.connectionString, {
      mediaCdnBaseUrl: env.MEDIA_CDN_BASE_URL,
    }),
  };
}
