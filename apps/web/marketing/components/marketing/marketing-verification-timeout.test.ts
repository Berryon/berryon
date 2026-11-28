import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { runInNewContext } from "node:vm";
import { transformSync } from "esbuild";
import { parseSync, Visitor } from "oxc-parser";
import { ApiError } from "@/lib/api";
import { componentCopy } from "../../data/locales/components";

test("verification gates the upload, allows a localized timeout retry, and reopens login on 401", async () => {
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
    const calls: string[] = [];
    let verificationError: Error | null = new GenerationVerificationTimeoutError(
      "raw internal timeout",
    );
    const submit = runInNewContext(code, {
      Error,
      ApiError,
      GenerationVerificationTimeoutError,
      copy,
      compact: undefined,
      canSubmit: true,
      sessionPending: false,
      isSignedIn: true,
      sessionData: { user: { id: "test-user" } },
      promptFirstPurchase: async () => {
        calls.push("purchase gate");
        return false;
      },
      ensureAppGenerationClearance: async () => {
        assert.equal(statuses.at(-1), "submitting");
        calls.push("verify");
        if (verificationError) throw verificationError;
      },
      requestAuth: () => calls.push("sign in"),
      submittingRef,
      prompt: "",
      pendingGenerateAttemptRef: { current: null },
      pendingGenerateKey: "pending",
      removeStorage: () => {},
      isLogoGenerator: false,
      isThumbnail: false,
      recoveryTool: undefined,
      isInternalPromptTool: true,
      referenceImage: { file: {} },
      selectedPrompt: undefined,
      selectedPromptSlug: "photo-to-dreamcore",
      page: { slug: "ai-dreamcore-generator" },
      getPromptAspectRatio: () => "1:1",
      trackMarketingToolEvent: () => {},
      setTask: () => {},
      setStatus: (status: string) => statuses.push(status),
      setError: (error: string | null) => errors.push(error),
      uploadMarketingToolImage: async () => {
        calls.push("upload");
        return "https://example.com/reference.png";
      },
      generateMarketingToolImage: async ({ referenceImageUrl }: { referenceImageUrl: string }) => {
        assert.equal(referenceImageUrl, "https://example.com/reference.png");
        calls.push("generate");
        return { task: { id: "task", status: "succeeded" } };
      },
      lastTaskKey: "last-task",
      writeStorage: () => {},
      trackResultReady: () => {},
    }) as () => Promise<void>;
    await submit();
    assert.equal(errors.at(-1), copy.errors.verificationTimedOut);
    assert.equal(statuses.at(-1), "failed");
    assert.equal(submittingRef.current, false);
    assert.deepEqual(calls, ["purchase gate", "verify"]);

    verificationError = null;
    calls.length = 0;
    await submit();
    assert.deepEqual(calls, ["purchase gate", "verify", "upload", "generate"]);
    assert.equal(statuses.at(-1), "succeeded");

    verificationError = new ApiError("Unauthorized", "UNAUTHORIZED", undefined, 401);
    calls.length = 0;
    await submit();
    assert.deepEqual(calls, ["purchase gate", "verify", "sign in"]);
    assert.equal(statuses.at(-1), "idle");
    assert.equal(errors.at(-1), null);
    assert.equal(submittingRef.current, false);

    if (locale !== "en") {
      assert.notEqual(
        copy.errors.verificationTimedOut,
        componentCopy.en.marketingToolRunner.errors.verificationTimedOut,
      );
    }
  }
});
