import { existsSync } from "node:fs";
import { fileURLToPath, pathToFileURL } from "node:url";
import {
  getMissingCloudSecurityDomains,
  isCloudSecurityRegistered,
} from "./security-policy-registry";

const DEFAULT_CANDIDATE_PATHS = ["../bootstrap.cloud.ts", "../bootstrap.cloud.js"] as const;

let loadPromise: Promise<boolean> | null = null;

export async function loadCloudSecurityExtension(
  candidates: readonly string[] = DEFAULT_CANDIDATE_PATHS,
  baseUrl: string = import.meta.url,
): Promise<boolean> {
  const isDefault = candidates === DEFAULT_CANDIDATE_PATHS && baseUrl === import.meta.url;
  if (isDefault && loadPromise) return loadPromise;

  const task = (async () => {
    for (const rel of candidates) {
      const candidatePath = fileURLToPath(new URL(rel, baseUrl));
      if (!existsSync(candidatePath)) continue;
      const moduleUrl = pathToFileURL(candidatePath).href;
      await import(moduleUrl);
      return isCloudSecurityRegistered();
    }
    return isCloudSecurityRegistered();
  })();

  if (isDefault) loadPromise = task;
  return task;
}

export async function ensureCloudSecurityReady(options: {
  required: boolean;
  candidates?: readonly string[];
  baseUrl?: string;
}): Promise<boolean> {
  const registered = await loadCloudSecurityExtension(options.candidates, options.baseUrl);
  if (options.required && !registered) {
    const missing = getMissingCloudSecurityDomains();
    const detail =
      missing.length > 0 ? ` Missing domains: ${missing.join(", ")}.` : " Missing provider name.";
    throw new Error(
      `BERRYON_REQUIRE_CLOUD_SECURITY is enabled, but no complete Cloud security provider was registered.${detail}`,
    );
  }
  return registered;
}

export function resetCloudSecurityLoaderForTest(): void {
  loadPromise = null;
}
