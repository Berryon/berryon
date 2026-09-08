import { ensureGenerationTurnstileClearance } from "@/components/auth/turnstile-widget";
import { env } from "@/env";

export async function ensureAppGenerationClearance(refreshClearance = false) {
  if (!env.VITE_TURNSTILE_SITE_KEY) return;
  await ensureGenerationTurnstileClearance(
    env.VITE_TURNSTILE_SITE_KEY,
    env.VITE_API_URL,
    refreshClearance,
  );
}

export async function generationCommandHeaders(options: { refreshClearance?: boolean } = {}) {
  await ensureAppGenerationClearance(options.refreshClearance);
  return { "Idempotency-Key": crypto.randomUUID() };
}
