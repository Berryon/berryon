import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";

const entrypoint = readFileSync(resolve(import.meta.dirname, "index.ts"), "utf8");

describe("media processor worker entrypoint", () => {
  it("re-exports ContainerProxy so container materialization can start", () => {
    // Cloudflare Containers fails every container call at runtime with
    // "ctx.exports.ContainerProxy is undefined" unless the Worker entrypoint
    // re-exports ContainerProxy from @cloudflare/containers. Wrangler dry-run
    // cannot detect this, so pin it with a source-level regression test.
    expect(entrypoint).toMatch(/export \{ ContainerProxy \} from "@cloudflare\/containers"/);
  });
});
