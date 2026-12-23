import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { pathToFileURL } from "node:url";
import { afterEach, describe, expect, it } from "vitest";
import {
  ensureCloudSecurityReady,
  loadCloudSecurityExtension,
  resetCloudSecurityLoaderForTest,
} from "./cloud-security-loader";
import {
  getCloudSecurityProviderName,
  isCloudSecurityRegistered,
  resetSecurityPolicyProvider,
} from "./security-policy-registry";

describe("cloud-security-loader", () => {
  const tempDirs: string[] = [];

  afterEach(() => {
    resetSecurityPolicyProvider();
    resetCloudSecurityLoaderForTest();
    while (tempDirs.length > 0) {
      const dir = tempDirs.pop();
      if (dir) rmSync(dir, { recursive: true, force: true });
    }
  });

  it("allows startup when optional and no Cloud extension file exists", async () => {
    const dir = mkdtempSync(join(tmpdir(), "berryon-cloud-sec-"));
    tempDirs.push(dir);
    const baseUrl = pathToFileURL(join(dir, "loader.ts")).href;

    const registered = await ensureCloudSecurityReady({
      required: false,
      candidates: ["./bootstrap.cloud.ts"],
      baseUrl,
    });
    expect(registered).toBe(false);
    expect(isCloudSecurityRegistered()).toBe(false);
  });

  it("fails closed when required and no Cloud extension registers", async () => {
    const dir = mkdtempSync(join(tmpdir(), "berryon-cloud-sec-"));
    tempDirs.push(dir);
    const baseUrl = pathToFileURL(join(dir, "loader.ts")).href;

    await expect(
      ensureCloudSecurityReady({
        required: true,
        candidates: ["./bootstrap.cloud.ts"],
        baseUrl,
      }),
    ).rejects.toThrow(/BERRYON_REQUIRE_CLOUD_SECURITY/);
  });

  it("loads a present Cloud extension module and verifies complete domain registration", async () => {
    const dir = mkdtempSync(join(tmpdir(), "berryon-cloud-sec-"));
    tempDirs.push(dir);
    const registryUrl = pathToFileURL(
      join(import.meta.dirname, "security-policy-registry.ts"),
    ).href;
    writeFileSync(
      join(dir, "bootstrap.cloud.mjs"),
      `import { registerSecurityPolicyProvider } from ${JSON.stringify(registryUrl)};
registerSecurityPolicyProvider(
  {
    signupRisk: {},
    generationClearance: {},
    contentModeration: {},
    rateLimit: {},
  },
  { providerName: "fixture-cloud" },
);
`,
    );
    const baseUrl = pathToFileURL(join(dir, "loader.ts")).href;

    const registered = await loadCloudSecurityExtension(["./bootstrap.cloud.mjs"], baseUrl);
    expect(registered).toBe(true);
    expect(getCloudSecurityProviderName()).toBe("fixture-cloud");

    await expect(
      ensureCloudSecurityReady({
        required: true,
        candidates: ["./bootstrap.cloud.mjs"],
        baseUrl,
      }),
    ).resolves.toBe(true);
  });
});
