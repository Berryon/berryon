import type { MediaProcessorBinding } from "./adapters/media/materializer";

export type RuntimeEnv = Omit<
  Env,
  | "MEDIA_PROCESSOR"
  | "PAYMENT_NOTIFICATIONS_ENABLED"
  | "APIMART_WEBHOOK_BASE_URL"
  | "FAL_WEBHOOK_BASE_URL"
> & {
  MEDIA_PROCESSOR: MediaProcessorBinding;
  SENTRY_DSN?: string;
  GENERATION_RUNTIME_SERVICE_TOKEN: string;
  MEDIA_CANARY_TOKEN?: string;
  ALERT_WEBHOOK_TOKEN?: string;
  FAL_KEY: string;
  APIMART_API_KEY?: string;
  APIMART_WEBHOOK_BASE_URL?: string;
  FAL_WEBHOOK_BASE_URL?: string;
  MEDIA_CDN_BASE_URL: string;
  PAYMENT_NOTIFICATIONS_ENABLED: string;
  FEISHU_PAYMENT_WEBHOOK_URL: string;
  FEISHU_PAYMENT_WEBHOOK_SECRET: string;
};
