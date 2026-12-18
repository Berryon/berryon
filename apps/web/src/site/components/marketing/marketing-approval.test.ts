import assert from "node:assert/strict";
import test from "node:test";
import { buildMarketingToolImageBody } from "@/lib/marketing-tool-client";
import { estimateMarketingToolMicroUsd } from "../../lib/marketing-tools-api";
import { readMarketingSubmission, submitMarketingImage } from "./future-art-submission";

const source = "https://img.berryon.ai/input.png";

test("marketing image approval matches the selected size, quality and edit endpoint", () => {
  for (const model of ["gpt-image-2.6-flare", "nano-banana-2.1", "seedream-4.5"] as const) {
    for (const aspectRatio of ["1:1", "4:5", "auto"] as const) {
      const request = buildMarketingToolImageBody({
        toolSlug: "model-generator",
        model,
        aspectRatio,
        referenceImageUrl: source,
      });
      assert.equal(
        request.approvedMicroUsd,
        estimateMarketingToolMicroUsd(undefined, {
          modelId: model,
          aspectRatio,
          referenceImageCount: 1,
        }),
      );
    }
  }
  const input = { toolSlug: "model-generator", model: "ideogram-4.5", quality: "high" } as const;
  assert.equal(buildMarketingToolImageBody(input).approvedMicroUsd, 120000);
  assert.equal(
    buildMarketingToolImageBody({ ...input, referenceImageUrl: source }).approvedMicroUsd,
    264000,
  );
  assert.equal(
    buildMarketingToolImageBody({ toolSlug: "ai-background-changer", referenceImageUrl: source })
      .approvedMicroUsd,
    74400,
  );
});

test("recovering a marketing submission keeps the original cap and never infers a higher one", async () => {
  const tool = "ai-future-art-generator";
  const owner = "user";
  let stored: string | null = null;
  const cache = {
    getItem: () => stored,
    setItem: (_key: string, value: string) => {
      stored = value;
    },
    removeItem: () => {
      stored = null;
    },
  };
  const attempt = {
    owner,
    tool,
    cache,
    prepare: async () =>
      ({ toolSlug: tool, promptSlug: "future-art", aspectRatio: "1:1", prompt: "Ice" }) as const,
    send: async () => {
      throw new Error("network failure");
    },
    acknowledge: () => {},
  } as const;
  await assert.rejects(submitMarketingImage(attempt), /network failure/);
  const pending = readMarketingSubmission(owner, cache, tool);
  assert.ok(pending?.body.approvedMicroUsd);
  for (const cap of [123, undefined]) {
    stored = JSON.stringify({ ...pending, body: { ...pending.body, approvedMicroUsd: cap } });
    await submitMarketingImage({
      ...attempt,
      send: async (body, { key }) => {
        assert.equal(key, pending.key);
        assert.equal(body.approvedMicroUsd, cap ?? 0);
        return { task: { id: "task" } };
      },
    });
    assert.equal(cache.getItem(), null);
  }
});
