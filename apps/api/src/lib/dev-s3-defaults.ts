import { execFileSync } from "node:child_process";

function resolveDevelopmentWebOrigin(source: NodeJS.ProcessEnv): string {
  const portlessUrl = source.PORTLESS_URL?.trim();
  if (portlessUrl) {
    try {
      const url = new URL(portlessUrl);
      url.hostname = url.hostname.replace(/(^|\.)api\./, "$1");
      return url.origin;
    } catch {}
  }

  const frontendUrl = source.FRONTEND_URL?.trim();
  if (frontendUrl) {
    try {
      return new URL(frontendUrl).origin;
    } catch {}
  }

  try {
    const discovered = execFileSync("portless", ["get", "berryon"], {
      encoding: "utf-8",
      timeout: 3000,
      stdio: ["ignore", "pipe", "ignore"],
    }).trim();
    if (discovered) return discovered.replace(/\/+$/, "");
  } catch {}

  return "http://localhost:5174";
}

const localStorage = {
  S3_ENDPOINT: "http://127.0.0.1:9005",
  S3_BUCKET_NAME: "berryon-media",
  S3_ACCESS_KEY_ID: "berryon-s3-admin",
  S3_SECRET_ACCESS_KEY: "berryon-local-dev-s3-secret",
  S3_REGION: "us-east-1",
  S3_FORCE_PATH_STYLE: "true",
};

export function usesLocalDevStorage(source: NodeJS.ProcessEnv): boolean {
  if (
    source.NODE_ENV !== "development" ||
    source.SELF_HOST_MODE === "true" ||
    source.SELF_HOST_MODE === "1"
  )
    return false;
  if (source.R2_ACCOUNT_ID || source.R2_ACCESS_KEY_ID || source.R2_SECRET_ACCESS_KEY) return false;
  return Object.entries(localStorage).every(
    ([key, value]) => !source[key]?.trim() || source[key]?.trim() === value,
  );
}

export function applyDevS3Defaults(source: NodeJS.ProcessEnv = process.env): boolean {
  if (!usesLocalDevStorage(source)) return false;
  let changed = false;
  for (const [key, value] of Object.entries(localStorage)) {
    if (!source[key]?.trim()) {
      source[key] = value;
      changed = true;
    }
  }
  if (source.S3_PRESIGN_ENDPOINT?.trim() && source.S3_PUBLIC_URL?.trim()) return changed;
  const origin = resolveDevelopmentWebOrigin(source);
  if (!source.S3_PRESIGN_ENDPOINT?.trim()) source.S3_PRESIGN_ENDPOINT = origin;
  if (!source.S3_PUBLIC_URL?.trim()) source.S3_PUBLIC_URL = `${origin}/media`;
  return true;
}
