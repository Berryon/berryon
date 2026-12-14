import { env } from "../env";

/**
 * Self-Host flexible provider / BYOK routing only applies when `SELF_HOST_MODE`
 * is explicitly active. Cloud production always preserves strict model-registry
 * provider ownership.
 */
export function isSelfHostMode(): boolean {
  if (process.env.SELF_HOST_MODE === "false" || process.env.SELF_HOST_MODE === "0") {
    return false;
  }
  if (process.env.SELF_HOST_MODE === "true" || process.env.SELF_HOST_MODE === "1") {
    return true;
  }
  return Boolean(env.SELF_HOST_MODE);
}
