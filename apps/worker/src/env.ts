import { z } from "zod";

const workerEnvSchema = z.object({
  DATABASE_URL: z.string().url(),
  NODE_ENV: z.enum(["development", "production", "test"]).default("development"),
  // fal.ai
  FAL_KEY: z.string().optional(),
  // APIMart
  APIMART_API_KEY: z.string().optional(),
  APIMART_BASE_URL: z.string().url().default("https://api.apimart.ai"),
  // Replicate API token for layer decomposition
  REPLICATE_API_TOKEN: z.string().optional(),
  // Cloudflare R2
  R2_ACCOUNT_ID: z.string().optional(),
  R2_ACCESS_KEY_ID: z.string().optional(),
  R2_SECRET_ACCESS_KEY: z.string().optional(),
  R2_BUCKET: z.string().default("berryon-medias"),
  // Legacy worker stays dependency-free; production sets the canonical host explicitly.
  R2_CDN_DOMAIN: z.string().default("cdn.berryon.ai"),
  // Worker tuning (all optional, have defaults in startWorker)
  GENERATION_WORKER_CONCURRENCY: z.string().optional(),
  GENERATION_WORKER_POLL_INTERVAL_MS: z.string().optional(),
  GENERATION_TASK_STALE_AFTER_MS: z.string().optional(),
  GENERATION_TASK_HEARTBEAT_INTERVAL_MS: z.string().optional(),
  FAL_PROVIDER_CONCURRENCY: z.string().optional(),
  APIMART_PROVIDER_CONCURRENCY: z.string().optional(),
  // Generation cutover/rollback control. Payment notifications are owned by the
  // Cloudflare payment Workflow; this Worker no longer polls payment_notifications.
  LEGACY_GENERATION_CLAIMS_ENABLED: z
    .enum(["true", "false"])
    .default("true")
    .transform((value) => value === "true"),
});

export type WorkerEnvVars = z.infer<typeof workerEnvSchema>;

/**
 * Validates and returns worker environment variables
 * Throws an error if validation fails
 */
export function validateWorkerEnv(source: NodeJS.ProcessEnv = process.env): WorkerEnvVars {
  const result = workerEnvSchema.safeParse(source);

  if (!result.success) {
    console.error("❌ Invalid worker environment variables:");
    console.error(result.error.flatten().fieldErrors);
    throw new Error("Invalid worker environment variables");
  }

  return result.data;
}
