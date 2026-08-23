import { executeTurnstileOnce } from "@/components/auth/turnstile-widget";
import { env } from "@/env";

export async function generationCommandHeaders() {
  const turnstileToken = env.VITE_TURNSTILE_ENABLED
    ? await executeTurnstileOnce(env.VITE_TURNSTILE_SITE_KEY, "generation")
    : undefined;

  return {
    ...(turnstileToken ? { "CF-Turnstile-Response": turnstileToken } : {}),
    "Idempotency-Key": crypto.randomUUID(),
  };
}
