import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";

const source = readFileSync(resolve(import.meta.dirname, "r2-bridge.ts"), "utf8");

describe("r2 bridge PUT length handling", () => {
  it("buffers the bounded PUT body so R2 receives a known-length body", () => {
    // Cloudflare R2 rejects streamed bodies without a known length, and the
    // Workers runtime in this project exposes no FixedLengthStream global or
    // cloudflare:workers export (verified against a deployed container). The
    // bridge therefore collects the bounded stream into an ArrayBuffer before
    // the put. Node-based unit tests with a fake bucket cannot reproduce the
    // runtime rejection, hence the source-level regression pin.
    expect(source).toMatch(/new Response\(\s*boundedStream\(request\.body/);
    expect(source).toMatch(/\.arrayBuffer\(\)/);
  });
});
