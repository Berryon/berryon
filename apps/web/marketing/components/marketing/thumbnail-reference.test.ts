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

for (const scenario of ["success", "fetch-failure", "invalid-file", "stale", "stale-read"]) {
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
      readReferenceImageFile: async () => {
        await Promise.resolve();
        if (scenario === "stale-read") {
          attempt.current++;
          reference = "new-selection";
          loading = false;
        }
        return scenario === "invalid-file"
          ? { error: "referenceReadFailed" }
          : { file: true, previewUrl: "blob:reference" };
      },
      URL: { revokeObjectURL() {} },
      referenceSelectionAllowed: { current: true },
      referenceMounted: { current: true },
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
      "stale-read": "new-selection",
    };
    assert.equal(reference, expected[scenario as keyof typeof expected]);
    assert.equal(loading, false);
    assert.equal(error, ["fetch-failure", "invalid-file"].includes(scenario) ? "failed" : null);
  });
}

for (const surface of ["image-to-prompt", "marketing-runner"]) {
  test(`${surface} releases late previews after unmount and survives StrictMode remount`, async () => {
    const surfaceSource =
      surface === "marketing-runner"
        ? source
        : readFileSync(
            new URL("../../../src/components/public/image-to-prompt-tool.tsx", import.meta.url),
            "utf8",
          );
    const handlerName = surface === "marketing-runner" ? "handleReferenceFileChange" : "chooseFile";
    let handlerSource = "";
    let lifecycleSource = "";
    new Visitor({
      VariableDeclarator(node) {
        if (node.id.type === "Identifier" && node.id.name === handlerName && node.init)
          handlerSource = surfaceSource.slice(node.init.start, node.init.end);
      },
      CallExpression(node) {
        if (node.callee.type !== "Identifier" || node.callee.name !== "useEffect") return;
        const callback = node.arguments[0];
        if (!callback) return;
        const candidate = surfaceSource.slice(callback.start, callback.end);
        if (candidate.includes("referenceMounted.current = true")) lifecycleSource = candidate;
      },
    }).visit(parseSync("surface.tsx", surfaceSource).program);
    assert.ok(handlerSource);
    assert.ok(lifecycleSource);
    const attempts = { current: 0 };
    const mounted = { current: true };
    const reads: ((result: unknown) => void)[] = [];
    const revoked: string[] = [];
    let selected: unknown = null;
    let updates = 0;
    const update = () => updates++;
    const select = (value: unknown) => {
      selected = value;
      updates++;
    };
    const context = {
      currentAttempt: attempts,
      referenceLoadAttempt: attempts,
      referenceMounted: mounted,
      referenceSelectionAllowed: { current: true },
      submittingRef: { current: false },
      submitting: false,
      hasActiveTask: false,
      isThumbnail: false,
      canReplaceMarketingToolReference: () => true,
      readReferenceImageFile: () => new Promise((resolve) => reads.push(resolve)),
      URL: { revokeObjectURL: (url: string) => revoked.push(url) },
      setLoadingReference: update,
      setReferenceImage: select,
      setReferenceImageError: update,
      setImage: select,
      setAnalysis: update,
      setPrompt: update,
      setError: update,
      setPaymentRequired: update,
    };
    const compiled = transformSync(`({ select: ${handlerSource}, mount: ${lifecycleSource} })`, {
      loader: "tsx",
    }).code;
    const handlers = runInNewContext(compiled, context) as {
      select: (file: File) => Promise<unknown>;
      mount: () => () => void;
    };
    const cleanup = handlers.mount();
    const pending = handlers.select(new File(["first"], "first.png"));
    cleanup();
    const updatesAtUnmount = updates;
    const remountCleanup = handlers.mount();
    reads[0]({ error: null, file: true, previewUrl: "blob:late" });
    await pending;
    assert.equal(updates, updatesAtUnmount, "late reads must not update an unmounted selection");
    assert.equal(selected, null);
    assert.deepEqual(revoked, ["blob:late"]);
    const next = handlers.select(new File(["next"], "next.png"));
    const nextReference = { error: null, file: true, previewUrl: "blob:next" };
    reads[1](nextReference);
    await next;
    assert.equal(selected, nextReference, "StrictMode setup must allow the new selection");
    remountCleanup();
  });
}
