import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { runInNewContext } from "node:vm";
import { transformSync } from "esbuild";
import { parseSync, Visitor } from "oxc-parser";
import { componentCopy } from "../../data/locales/components";

test("verification timeout shows localized recovery and releases the submit lock", async () => {
  const source = readFileSync(new URL("./MarketingToolRunner.tsx", import.meta.url), "utf8");
  const parsed = parseSync("MarketingToolRunner.tsx", source);
  assert.deepEqual(parsed.errors, []);
  let callback = "";
  new Visitor({
    VariableDeclarator(node) {
      if (
        node.id.type === "Identifier" &&
        node.id.name === "submitGeneration" &&
        node.init?.type === "CallExpression"
      ) {
        const fn = node.init.arguments[0];
        assert.ok(fn);
        callback = source.slice(fn.start, fn.end);
      }
    },
  }).visit(parsed.program);
  assert.ok(callback);
  const { code } = transformSync(`(${callback})`, { loader: "tsx", target: "es2022" });
  class GenerationVerificationTimeoutError extends Error {}

  for (const locale of ["en", "zh-CN", "ja", "ko"] as const) {
    const copy = componentCopy[locale].marketingToolRunner;
    const submittingRef = { current: false };
    const statuses: string[] = [];
    const errors: (string | null)[] = [];
    let attempts = 0;
    const submit = runInNewContext(code, {
      Error,
      ApiError: class extends Error {},
      GenerationVerificationTimeoutError,
      copy,
      compact: undefined,
      canSubmit: true,
      sessionPending: false,
      isSignedIn: true,
      sessionData: { user: { id: "test-user" } },
      promptFirstPurchase: async () => false,
      submittingRef,
      prompt: "",
      pendingGenerateAttemptRef: { current: null },
      pendingGenerateKey: "pending",
      removeStorage: () => {},
      isLogoGenerator: false,
      isThumbnail: false,
      recoveryTool: undefined,
      isInternalPromptTool: true,
      referenceImage: null,
      selectedPrompt: undefined,
      selectedPromptSlug: "oil-painting",
      page: { slug: "photo-to-oil-painting" },
      getPromptAspectRatio: () => "1:1",
      trackMarketingToolEvent: () => {},
      setTask: () => {},
      setStatus: (status: string) => statuses.push(status),
      setError: (error: string | null) => errors.push(error),
      generateMarketingToolImage: async () => {
        attempts++;
        throw new GenerationVerificationTimeoutError("raw internal timeout");
      },
    }) as () => Promise<void>;
    await submit();
    assert.equal(errors.at(-1), copy.errors.verificationTimedOut);
    assert.equal(statuses.at(-1), "failed");
    assert.equal(submittingRef.current, false);
    await submit();
    assert.equal(attempts, 2, "explicit retry is not blocked by the old submit lock");
    if (locale !== "en") {
      assert.notEqual(
        copy.errors.verificationTimedOut,
        componentCopy.en.marketingToolRunner.errors.verificationTimedOut,
      );
    }
  }
});
