import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { MEDIA_CANONICAL_CDN_HOST, MEDIA_CDN_HOSTS } from "@repo/shared/media-location";
import { describe, expect, it } from "vitest";

import { createRuntimeConfig, validateSourceUrl } from "./policy.js";

const wranglerConfig = readFileSync(resolve(import.meta.dirname, "../wrangler.jsonc"), "utf8");

function deployedSourceAllowlist(): string {
  const match = wranglerConfig.match(/"MEDIA_SOURCE_ALLOWLIST"\s*:\s*"([^"]*)"/);
  if (!match?.[1]) throw new Error("wrangler.jsonc does not define MEDIA_SOURCE_ALLOWLIST");
  return match[1];
}

describe("deployed media source allowlist", () => {
  // Input preparation (inpaint/expand/decompose) downloads user uploads from Berryon's own CDN.
  // When cdn.berryon.ai became canonical, this list kept only the legacy aliases, so every
  // prepared input on a new upload failed before provider submission.
  it.each(MEDIA_CDN_HOSTS)("accepts Berryon media host %s", (host) => {
    const { sourceHosts } = createRuntimeConfig({
      MEDIA_SOURCE_ALLOWLIST: deployedSourceAllowlist(),
    });

    expect(validateSourceUrl(`https://${host}/users/u/uploads/source.jpg`, sourceHosts)).toEqual(
      new URL(`https://${host}/users/u/uploads/source.jpg`),
    );
  });

  it("accepts a canonical marketing-tool upload", () => {
    const { sourceHosts } = createRuntimeConfig({
      MEDIA_SOURCE_ALLOWLIST: deployedSourceAllowlist(),
    });
    const upload = `https://${MEDIA_CANONICAL_CDN_HOST}/users/u/marketing-tools/uploads/a.jpg`;

    expect(validateSourceUrl(upload, sourceHosts).hostname).toBe(MEDIA_CANONICAL_CDN_HOST);
  });
});
