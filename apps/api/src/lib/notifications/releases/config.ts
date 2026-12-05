export const FEISHU_BETA_RELEASE_WEBHOOK_URL = "FEISHU_BETA_RELEASE_WEBHOOK_URL";
export const FEISHU_BETA_RELEASE_WEBHOOK_SECRET = "FEISHU_BETA_RELEASE_WEBHOOK_SECRET";

type ReleaseNotificationEnv = {
  FEISHU_BETA_RELEASE_WEBHOOK_URL?: string;
  FEISHU_BETA_RELEASE_WEBHOOK_SECRET?: string;
};

export type ReleaseNotificationConfig =
  | { enabled: false; reason: "missing" | "incomplete" }
  | { enabled: true; webhookUrl: string; secret: string };

export function resolveReleaseNotificationConfig(
  env: ReleaseNotificationEnv,
): ReleaseNotificationConfig {
  const webhookUrl = env.FEISHU_BETA_RELEASE_WEBHOOK_URL?.trim();
  const secret = env.FEISHU_BETA_RELEASE_WEBHOOK_SECRET?.trim();

  if (!webhookUrl && !secret) return { enabled: false, reason: "missing" };
  if (!webhookUrl || !secret) return { enabled: false, reason: "incomplete" };
  return { enabled: true, webhookUrl, secret };
}
