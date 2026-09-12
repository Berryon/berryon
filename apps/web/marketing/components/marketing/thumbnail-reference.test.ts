import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { runInNewContext } from "node:vm";
import { transformSync } from "esbuild";
import { parseSync, Visitor } from "oxc-parser";

// Exercise the actual asynchronous reference transition, including replacement races.
const source = readFileSync(new URL("./MarketingToolRunner.tsx", import.meta.url), "utf8");
const callbacks = new Map<string, string>();
new Visitor({
  VariableDeclarator(node) {
    if (
      node.id.type === "Identifier" &&
      ["loadReferenceExample", "handleReferenceFileChange"].includes(node.id.name) &&
      node.init
    )
      callbacks.set(node.id.name, source.slice(node.init.start, node.init.end));
  },
}).visit(parseSync("runner.tsx", source).program);

for (const scenario of ["success", "fetch-failure", "invalid-file", "stale"]) {
  test(`thumbnail adaptation reference: ${scenario}`, async () => {
    let reference = "original";
    let mode = "create";
    let loading = false;
    let error: string | null = null;
    const attempt = { current: 0 };
    const context = {
      isThumbnail: true,
      submittingRef: { current: false },
      hasActiveTask: false,
      canReplaceMarketingToolReference: () => true,
      readReferenceImageFile: () =>
        scenario === "invalid-file" ? { error: "referenceReadFailed" } : { file: true },
      referenceSelectionAllowed: { current: true },
      referenceLoadAttempt: attempt,
      setLoadingReference: (value: boolean) => {
        loading = value;
      },
      setReferenceImage: (value: unknown) => {
        reference = value ? "approved-cover" : "cleared";
      },
      setReferenceImageError: (value: string | null) => {
        error = value;
      },
      copy: { errors: { referenceReadFailed: "failed" } },
      File,
      fetch: async () => ({
        ok: scenario !== "fetch-failure",
        blob: async () => {
          if (scenario === "stale") {
            attempt.current++;
            reference = "new-selection";
            loading = false;
          }
          return new Blob(["image"], { type: "image/webp" });
        },
      }),
      handlePromptSelectChange: () => {},
      setThumbnail: (update: (value: { mode: string }) => { mode: string }) => {
        mode = update({ mode }).mode;
      },
      prompt: "Video topic",
      page: { description: "Cover" },
      setPrompt: () => {},
    };
    const load = runInNewContext(
      transformSync(
        `const handleReferenceFileChange = ${callbacks.get("handleReferenceFileChange")}; (${callbacks.get("loadReferenceExample")})`,
        { loader: "tsx" },
      ).code,
      context,
    );
    await load({ src: "https://example.test/approved.webp", promptSlug: "thumbnail" }, true);
    assert.equal(mode, scenario === "success" ? "adapt" : "create");
    const expected = {
      success: "approved-cover",
      "fetch-failure": "original",
      "invalid-file": "original",
      stale: "new-selection",
    };
    assert.equal(reference, expected[scenario as keyof typeof expected]);
    assert.equal(loading, false);
    assert.equal(error, ["fetch-failure", "invalid-file"].includes(scenario) ? "failed" : null);
  });
}
