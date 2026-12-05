import { z } from "zod";

function isSelfHostMediaReferenceEnabled(): boolean {
  const proc = (globalThis as { process?: { env?: Record<string, string | undefined> } }).process;
  if (
    proc?.env?.SELF_HOST_MODE === "true" ||
    proc?.env?.SELF_HOST_MODE === "1" ||
    proc?.env?.S3_PUBLIC_URL?.trim()
  ) {
    return true;
  }
  const importMetaEnv = (import.meta as { env?: Record<string, unknown> } | undefined)?.env;
  return (
    importMetaEnv?.VITE_SELF_HOST_MODE === "true" ||
    importMetaEnv?.VITE_SELF_HOST_MODE === "1" ||
    importMetaEnv?.VITE_SELF_HOST_MODE === true
  );
}

/** Business commands carry durable media references; bytes belong in uploads. */
export const mediaReferenceSchema = z
  .string()
  .max(4096)
  .url()
  .refine((value) => {
    try {
      const url = new URL(value);
      if (value.trim() !== value || url.username || url.password) {
        return false;
      }
      if (url.protocol === "https:" && !url.port) {
        return true;
      }
      if (
        isSelfHostMediaReferenceEnabled() &&
        (url.protocol === "http:" || url.protocol === "https:")
      ) {
        return true;
      }
      return false;
    } catch {
      return false;
    }
  }, "Upload media first and use its HTTPS resource URL");
