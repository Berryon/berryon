import assert from "node:assert/strict";
import test from "node:test";
import { ApiError } from "@/lib/api";
import { sendMarketingToolImageBody } from "@/lib/marketing-tool-client";
import {
  discardMarketingSubmission,
  inspectMarketingSubmission,
  readMarketingSubmission,
  submitMarketingImage,
} from "./future-art-submission";

function fixture() {
  const values = new Map<string, string>();
  const cache = {
    getItem: (key: string) => values.get(key) ?? null,
    setItem: (key: string, value: string) => {
      values.set(key, value);
    },
    removeItem: (key: string) => {
      values.delete(key);
    },
  };
  const request = {
    toolSlug: "ai-future-art-generator",
    promptSlug: "future-art",
    model: "gpt-image-2.6-flare",
    aspectRatio: "auto",
    prompt: "Preserve the earpads",
    referenceImageUrl: "https://example.test/confirmed.webp",
  } as const;
  const owner = "owner";
  const acknowledged: string[] = [];
  const submit = {
    cache,
    tool: request.toolSlug,
    owner,
    prepare: async () => request,
    acknowledge: (id: string) => {
      acknowledged.push(id);
    },
  };
  return { cache, owner, acknowledged, submit };
}

test("lost acknowledgement replays the same body, owned URL and key after reload without another upload", async () => {
  const { cache, owner, submit, acknowledged } = fixture();
  await assert.rejects(
    submitMarketingImage({
      ...submit,
      send: async (body, identity) => {
        const pending = readMarketingSubmission(owner, cache, submit.tool);
        assert.deepEqual(pending, { body, key: identity.key, owner });
        assert.deepEqual(body.referenceImages, ["https://example.test/confirmed.webp"]);
        throw new TypeError("response lost");
      },
    }),
    /response lost/,
  );
  const pending = readMarketingSubmission(owner, cache, submit.tool)!;
  assert.equal(readMarketingSubmission("another-owner", cache, submit.tool), null);
  const replay = {
    ...submit,
    prepare: async () => assert.fail("must not re-upload or rebuild request"),
  };
  await assert.rejects(
    submitMarketingImage({
      ...replay,
      send: async () => {
        throw new ApiError("rate limited", "RATE_LIMITED", undefined, 429);
      },
    }),
    /rate limited/,
  );
  assert.deepEqual(readMarketingSubmission(owner, cache, submit.tool), pending);
  const result = await submitMarketingImage({
    ...replay,
    send: async (body, identity) => {
      assert.equal(identity.key, pending.key);
      assert.deepEqual(body, pending.body);
      return { task: { id: "original-task" } };
    },
  });
  assert.equal(result.task.id, "original-task");
  assert.deepEqual(acknowledged, ["original-task"]);
  assert.equal(readMarketingSubmission(owner, cache, submit.tool), null);
  await submitMarketingImage({
    ...submit,
    send: async (_body, identity) => {
      assert.notEqual(identity.key, pending.key);
      return { task: { id: "next-task" } };
    },
  });
});

test("definite validation refusal permits an edited new request, and storage failure sends nothing", async () => {
  const { cache, owner, submit } = fixture();
  await assert.rejects(
    submitMarketingImage({
      ...submit,
      send: async () => {
        throw new ApiError("invalid brief", "BAD_REQUEST", undefined, 400);
      },
    }),
    /invalid brief/,
  );
  assert.equal(readMarketingSubmission(owner, cache, submit.tool), null);
  await assert.rejects(
    submitMarketingImage({
      ...submit,
      cache: {
        ...cache,
        setItem: () => {
          throw new Error("storage unavailable");
        },
      },
      send: async () => assert.fail("must save before sending"),
    }),
    /storage unavailable/,
  );
});

test("a different signed-in user cannot send the saved command", async (t) => {
  const { cache, owner, submit } = fixture();
  const fetch = t.mock.method(globalThis, "fetch", async () => assert.fail("unexpected POST"));
  await assert.rejects(
    submitMarketingImage({ ...submit, send: sendMarketingToolImageBody }),
    (error) => error instanceof ApiError && error.code === "UNAUTHORIZED",
  );
  assert.equal(fetch.mock.callCount(), 0);
  assert.equal(readMarketingSubmission(owner, cache, submit.tool), null);
});

test("an unreadable snapshot requires a deliberate discard by the same owner and cannot erase a newer command", async () => {
  const { cache, owner, submit } = fixture();
  const slot = "berryon-marketing-tool:ai-future-art-generator:pending-submission:owner";
  cache.setItem(slot, "broken");
  const snapshot = inspectMarketingSubmission(owner, cache, submit.tool)!;
  assert.equal(snapshot.pending, null);
  await assert.rejects(
    submitMarketingImage({
      ...submit,
      send: async () => assert.fail("must not issue a fresh command"),
    }),
  );
  assert.equal(discardMarketingSubmission(snapshot, "another-owner", cache), false);
  cache.setItem(slot, "changed");
  assert.equal(discardMarketingSubmission(snapshot, owner, cache), false);
  assert.equal(
    discardMarketingSubmission(
      inspectMarketingSubmission(owner, cache, submit.tool)!,
      owner,
      cache,
    ),
    true,
  );
  assert.equal(cache.getItem(slot), null);
});

test("a retro poster retry retains the confirmed photo, fixed ratio and first request key in its own slot", async () => {
  const { cache, owner, submit } = fixture();
  const tool = "retro-geometric-poster-maker" as const;
  const poster = {
    ...submit,
    tool,
    prepare: async () => ({
      toolSlug: tool,
      promptSlug: "retro-geometric-poster",
      aspectRatio: "3:4" as const,
      model: "gpt-image-2.6-flare" as const,
      referenceImageUrl: "https://example.test/confirmed-market.webp",
    }),
  };
  for (const invalid of [
    { aspectRatio: "auto" as const },
    { referenceImageUrl: undefined },
    { prompt: "unexpected brief" },
  ]) {
    await assert.rejects(
      submitMarketingImage({
        ...poster,
        prepare: async () => ({ ...(await poster.prepare()), ...invalid }),
        send: async () => assert.fail("must validate the poster before POST"),
      }),
    );
    assert.equal(readMarketingSubmission(owner, cache, tool), null);
  }
  await assert.rejects(
    submitMarketingImage({
      ...poster,
      send: async () => {
        throw new TypeError("response lost");
      },
    }),
  );
  const pending = readMarketingSubmission(owner, cache, tool);
  assert.ok(pending);
  assert.equal(readMarketingSubmission(owner, cache, submit.tool), null);
  assert.equal(readMarketingSubmission("another-owner", cache, tool), null);
  await submitMarketingImage({
    ...poster,
    prepare: async () => assert.fail("must reuse the earlier confirmed upload"),
    send: async (body, identity) => {
      assert.equal(identity.key, pending.key);
      assert.deepEqual(body.referenceImages, ["https://example.test/confirmed-market.webp"]);
      assert.equal(body.aspectRatio, "3:4");
      return { task: { id: "existing-poster" } };
    },
  });
  assert.equal(readMarketingSubmission(owner, cache, tool), null);
});
