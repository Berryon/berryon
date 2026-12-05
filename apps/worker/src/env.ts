import { z } from "zod";

const optionalUrlEnv = z.preprocess(
  (value) => (value === "" ? undefined : value),
  z.string().url().optional(),
);

const optionalStringEnv = z.preprocess(
  (value) => (value === "" ? undefined : value),
  z.string().optional(),
);

const workerEnvSchema = z.object({
  DATABASE_URL: z.string().url(),
  NODE_ENV: z.enum(["development", "production", "test"]).default("development"),
  SELF_HOST_MODE: z
    .string()
    .transform((v) => v === "true" || v === "1")
    .prefault("false"),
  BETTER_AUTH_SECRET: optionalStringEnv,
  BETTER_AUTH_URL: optionalUrlEnv,
  FRONTEND_URL: optionalUrlEnv,
  // fal.ai
  FAL_KEY: z.string().optional(),
  // APIMart
  APIMART_API_KEY: z.string().optional(),
  APIMART_BASE_URL: z.string().url().default("https://api.apimart.ai"),
  // Replicate API token for layer decomposition
  REPLICATE_API_TOKEN: z.string().optional(),
  // OpenAI-compatible LLM (optional, passed through shared self-host env)
  OPENAI_API_KEY: optionalStringEnv,
  OPENAI_BASE_URL: optionalUrlEnv,
  OPENAI_MODEL: z.preprocess((v) => (v === "" ? undefined : v), z.string().default("gpt-4o")),
  // Cloudflare R2
  R2_ACCOUNT_ID: z.string().optional(),
  R2_ACCESS_KEY_ID: z.string().optional(),
  R2_SECRET_ACCESS_KEY: z.string().optional(),
  R2_BUCKET: z.string().default("berryon-medias"),
  // Legacy worker stays dependency-free; production sets the canonical host explicitly.
  R2_CDN_DOMAIN: z.string().default("cdn.berryon.ai"),
  // Generic S3 / RustFS storage (for self-host deployments)
  S3_ENDPOINT: optionalUrlEnv,
  S3_PRESIGN_ENDPOINT: optionalUrlEnv,
  S3_PUBLIC_URL: optionalUrlEnv,
  S3_BUCKET_NAME: optionalStringEnv,
  S3_ACCESS_KEY_ID: optionalStringEnv,
  S3_SECRET_ACCESS_KEY: optionalStringEnv,
  S3_REGION: z.preprocess((v) => (v === "" ? undefined : v), z.string().default("us-east-1")),
  S3_FORCE_PATH_STYLE: z.preprocess(
    (v) => (v === "" ? undefined : v),
    z.enum(["true", "false"]).default("false"),
  ),
  BYOK_ENCRYPTION_KEY: optionalStringEnv,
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
