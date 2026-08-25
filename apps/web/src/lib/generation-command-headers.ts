import { ensureGenerationTurnstileClearance } from "@/components/auth/turnstile-widget";
import { env } from "@/env";
import { api } from "@/lib/api";
import { queryClient } from "@/lib/query-client";

const USER_ME_QUERY_KEY = ["user", "me"] as const;

async function isGenerationTurnstileCanaryUser() {
  try {
    const userData = await queryClient.fetchQuery({
      queryKey: USER_ME_QUERY_KEY,
      queryFn: async () => {
        const response = await api.api.user.me.$get();
        const json = await response.json();
        if (!json.success) throw new Error(json.error?.message || "Failed to fetch user data");
        return json.data;
      },
      retry: false,
    });
    return userData.isAdmin;
  } catch {
    // Canary checks must never block ordinary generation traffic.
    return false;
  }
}

export async function generationCommandHeaders() {
  if (env.VITE_TURNSTILE_SITE_KEY && (await isGenerationTurnstileCanaryUser())) {
    await ensureGenerationTurnstileClearance(env.VITE_TURNSTILE_SITE_KEY, env.VITE_API_URL);
  }

  return {
    "Idempotency-Key": crypto.randomUUID(),
  };
}
