import { ensureGenerationTurnstileClearance } from "@/components/auth/turnstile-widget";
import { env } from "@/env";

export async function generationCommandHeaders() {
  if (env.VITE_TURNSTILE_ENABLED) {
    await ensureGenerationTurnstileClearance(env.VITE_TURNSTILE_SITE_KEY, env.VITE_API_URL);
  }

  return {
    "Idempotency-Key": crypto.randomUUID(),
  };
}
