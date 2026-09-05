import { ensureGenerationTurnstileClearance } from "@/components/auth/turnstile-widget";
import { env } from "@/env";
import { queryClient } from "@/lib/query-client";

const USER_ME_QUERY_KEY = ["user", "me"] as const;

function isGenerationTurnstileCanaryUser() {
  return queryClient.getQueryData<{ isAdmin?: boolean }>(USER_ME_QUERY_KEY)?.isAdmin === true;
}

export async function generationCommandHeaders(options: { requireClearance?: boolean } = {}) {
  if (
    env.VITE_TURNSTILE_SITE_KEY &&
    (options.requireClearance || isGenerationTurnstileCanaryUser())
  ) {
    await ensureGenerationTurnstileClearance(env.VITE_TURNSTILE_SITE_KEY, env.VITE_API_URL);
  }

  return {
    "Idempotency-Key": crypto.randomUUID(),
  };
}
