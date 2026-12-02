import {
  clearGenerationClearanceCache,
  ensureGenerationTurnstileClearance,
} from "@/components/auth/turnstile-widget";
import { env } from "@/env";
import { ApiError } from "@/lib/api";

export async function ensureAppGenerationClearance(refreshClearance = false) {
  if (!env.VITE_TURNSTILE_SITE_KEY) return;
  await ensureGenerationTurnstileClearance(
    env.VITE_TURNSTILE_SITE_KEY,
    env.VITE_API_URL,
    refreshClearance,
  );
}

export async function generationCommandHeaders(
  options: { refreshClearance?: boolean; idempotencyKey?: string } = {},
) {
  await ensureAppGenerationClearance(options.refreshClearance);
  return { "Idempotency-Key": options.idempotencyKey ?? crypto.randomUUID() };
}

export async function submitGenerationCommand<T>(
  send: (headers: Record<string, string>) => Promise<T>,
  idempotencyKey?: string,
): Promise<T> {
  const headers = await generationCommandHeaders({ idempotencyKey });
  try {
    return await send(headers);
  } catch (error) {
    if (!(error instanceof ApiError) || error.code !== "GENERATION_CLEARANCE_REQUIRED") throw error;
  }
  const refreshed = await generationCommandHeaders({
    refreshClearance: true,
    idempotencyKey: headers["Idempotency-Key"],
  });
  try {
    return await send(refreshed);
  } catch (error) {
    if (error instanceof ApiError && error.code === "GENERATION_CLEARANCE_REQUIRED")
      clearGenerationClearanceCache();
    throw error;
  }
}
