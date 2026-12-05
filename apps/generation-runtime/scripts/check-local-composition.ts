import assert from "node:assert/strict";
import { createHash, randomUUID } from "node:crypto";
import { fileURLToPath } from "node:url";
import { getPlatformProxy } from "wrangler";
import {
  type MediaProcessorBinding,
  ServiceBindingMaterializer,
} from "../src/adapters/media/materializer";

const realR2 = process.env.BERRYON_LOCAL_REAL_R2 === "1";

// Connect to the running local Wrangler service through its named RPC binding.
const proxy = await getPlatformProxy<{
  MEDIA_PROCESSOR: MediaProcessorBinding;
  MEDIA_CDN_BASE_URL: string;
}>({
  configPath: fileURLToPath(new URL("../wrangler.jsonc", import.meta.url)),
  remoteBindings: false,
  persist: false,
});
const adapter = new ServiceBindingMaterializer(
  proxy.env.MEDIA_PROCESSOR,
  proxy.env.MEDIA_CDN_BASE_URL,
);
const taskId = randomUUID();
const attemptId = randomUUID();
try {
  const render = { template: "fit", revision: "1", width: 1600, height: 1600, text: [] };
  const input = {
    task: {
      taskId,
      status: "running" as const,
      provider: "fal" as const,
      providerModel: "fixture",
      requestPayload: { metadata: { deliverable: { id: taskId, slotKey: "fixture.1", render } } },
      stateVersion: 1,
      cancellationRequestedAt: null,
    },
    attempt: {
      attemptId,
      attemptNumber: 1,
      submissionKey: attemptId,
      providerEndpoint: "fixture",
      inputFingerprint: "0".repeat(64),
      providerRequestId: null,
      providerDeadlineAt: new Date(Date.now() + 240_000).toISOString(),
      pollCount: 0,
    },
    outputs: [
      {
        index: 0,
        mediaType: "image" as const,
        sourceUrl:
          "https://img.berryon.ai/marketing/seo/f921808c7595c31c/big-head/friends-source.webp",
      },
    ],
  };
  const review = await adapter.reviewComposition(input, {
    review: async ({ outputs }) => {
      assert.match(outputs[0]?.sourceUrl ?? "", /^data:image\/jpeg;base64,\/9j\//);
      return { kind: "clear" };
    },
  });
  const reviewedDigests: Record<number, string> = review.reviewedDigests;
  assert.match(reviewedDigests[0] ?? "", /^[a-f0-9]{64}$/);
  const [artifact] = await adapter.materialize({ ...input, reviewedDigests });
  assert.equal(artifact?.r2Key, `generation-results/${taskId}/${attemptId}/0`);
  assert.equal(artifact.mimeType, "image/png");
  assert.equal(artifact.width, 1600);
  assert.equal(artifact.height, 1600);
  if (realR2) {
    const url = `https://cdn.berryon.ai/${artifact.r2Key}`;
    const response = await fetch(url, { redirect: "error", signal: AbortSignal.timeout(60_000) });
    assert.equal(response.status, 200);
    const bytes = Buffer.from(await response.arrayBuffer());
    assert.equal(bytes.byteLength, artifact.fileSize);
    assert.equal(createHash("sha256").update(bytes).digest("hex"), reviewedDigests[0]);
    console.log("Public GET 200", url);
  }
  console.log(
    "Reviewed and composed",
    artifact.r2Key,
    reviewedDigests[0],
    artifact.fileSize,
    "bytes",
  );
} finally {
  try {
    if (!realR2) await adapter.discard({ taskId, attemptId, indexes: [0] });
  } finally {
    await proxy.dispose();
  }
}
