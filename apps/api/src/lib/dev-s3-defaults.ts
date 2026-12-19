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

export function applyDevS3Defaults(source: NodeJS.ProcessEnv = process.env): boolean {
  if (source.NODE_ENV !== "development") return false;
  if (!source.S3_ENDPOINT?.trim()) return false;
  if (source.SELF_HOST_MODE === "true" || source.SELF_HOST_MODE === "1") return false;

  const presignEndpoint = source.S3_PRESIGN_ENDPOINT?.trim();
  const publicUrl = source.S3_PUBLIC_URL?.trim();
  if (presignEndpoint && publicUrl) return false;

  const origin = resolveDevelopmentWebOrigin(source);
  let changed = false;
  if (!presignEndpoint) {
    source.S3_PRESIGN_ENDPOINT = origin;
    changed = true;
  }
  if (!publicUrl) {
    source.S3_PUBLIC_URL = `${origin}/media`;
    changed = true;
  }
  return changed;
}
