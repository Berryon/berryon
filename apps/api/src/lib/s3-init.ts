import {
  CreateBucketCommand,
  HeadBucketCommand,
  PutBucketPolicyCommand,
  S3Client,
} from "@aws-sdk/client-s3";
import { MEDIA_CONSOLIDATED_BUCKET } from "@repo/shared";
import { usesLocalDevStorage } from "./dev-s3-defaults";
import { ensureLocalStorageRoot, isLocalStorageDriver } from "./local-storage";
import { appLogger } from "./logger";

const SELF_HOST_PUBLIC_READ_PREFIXES = [
  "projects/*",
  "assets/*",
  "users/*",
  "generation-results/*",
  "generation-prepared/*",
  "generation-inputs/*",
  "marketing/*",
  "showcase/*",
  "brand-fonts/*",
] as const;

export function buildSelfHostPublicReadPolicy(bucketName: string): string {
  return JSON.stringify({
    Version: "2012-10-17",
    Statement: [
      {
        Effect: "Allow",
        Principal: { AWS: ["*"] },
        Action: ["s3:GetObject"],
        Resource: SELF_HOST_PUBLIC_READ_PREFIXES.map(
          (prefix) => `arn:aws:s3:::${bucketName}/${prefix}`,
        ),
      },
    ],
  });
}

function isBucketMissingError(error: unknown): boolean {
  if (!error || typeof error !== "object") return false;
  const err = error as { name?: string; Code?: string; $metadata?: { httpStatusCode?: number } };
  return (
    err.name === "NotFound" ||
    err.name === "NoSuchBucket" ||
    err.Code === "NoSuchBucket" ||
    err.$metadata?.httpStatusCode === 404
  );
}

function isBucketAlreadyExistsError(error: unknown): boolean {
  if (!error || typeof error !== "object") return false;
  const err = error as { name?: string; Code?: string };
  return (
    err.name === "BucketAlreadyOwnedByYou" ||
    err.name === "BucketAlreadyExists" ||
    err.Code === "BucketAlreadyOwnedByYou" ||
    err.Code === "BucketAlreadyExists"
  );
}

export interface EnsureSelfHostS3BucketOptions {
  client?: Pick<S3Client, "send">;
  sourceEnv?: NodeJS.ProcessEnv;
}

/**
 * Ensures the self-host S3/RustFS bucket exists and applies a least-privilege
 * anonymous `s3:GetObject`-only policy on public media prefixes (keeping
 * `agent-logs/` and bucket listing private). No-op unless `SELF_HOST_MODE` or
 * the bundled development store is configured.
 */
export async function ensureSelfHostS3Bucket(
  options: EnsureSelfHostS3BucketOptions = {},
): Promise<boolean> {
  const source = options.sourceEnv ?? process.env;
  if (isLocalStorageDriver(source)) {
    await ensureLocalStorageRoot(source);
    return true;
  }
  const selfHost = source.SELF_HOST_MODE === "true" || source.SELF_HOST_MODE === "1";
  const development = usesLocalDevStorage(source);
  const endpoint = source.S3_ENDPOINT?.trim() || "";
  if ((!selfHost && !development) || !endpoint) return false;

  const accessKeyId = source.S3_ACCESS_KEY_ID?.trim() || source.R2_ACCESS_KEY_ID?.trim() || "";
  const secretAccessKey =
    source.S3_SECRET_ACCESS_KEY?.trim() || source.R2_SECRET_ACCESS_KEY?.trim() || "";
  const bucketName =
    source.S3_BUCKET_NAME?.trim() || source.R2_BUCKET?.trim() || MEDIA_CONSOLIDATED_BUCKET;
  const region = source.S3_REGION?.trim() || "us-east-1";
  const forcePathStyle = source.S3_FORCE_PATH_STYLE === "true";

  if (!accessKeyId || !secretAccessKey) {
    appLogger.warn("skipping self-host S3 bucket init: missing S3 credentials");
    return false;
  }

  const client =
    options.client ??
    new S3Client({
      region,
      endpoint,
      forcePathStyle,
      credentials: { accessKeyId, secretAccessKey },
    });

  try {
    await client.send(new HeadBucketCommand({ Bucket: bucketName }));
  } catch (error) {
    if (!isBucketMissingError(error)) {
      throw error;
    }
    try {
      await client.send(new CreateBucketCommand({ Bucket: bucketName }));
      appLogger.info({ bucketName }, "created self-host S3 bucket");
    } catch (createError) {
      if (!isBucketAlreadyExistsError(createError)) {
        throw createError;
      }
    }
  }

  await client.send(
    new PutBucketPolicyCommand({
      Bucket: bucketName,
      Policy: buildSelfHostPublicReadPolicy(bucketName),
    }),
  );
  appLogger.info({ bucketName }, "applied least-privilege self-host S3 public prefix policy");
  return true;
}
