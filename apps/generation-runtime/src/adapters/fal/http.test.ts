import { describe, expect, it, vi } from "vitest";
import {
  createFalHttpClient,
  FAL_MAX_RESPONSE_BYTES,
  readFalContentPolicyFailure,
  readFalQueueResult,
} from "./http";

const FAILURE = {
  errorCode: "PROVIDER_CONTENT_POLICY",
  errorMessage: "errors.provider.contentPolicy",
};

function jsonResponse(value: unknown): Response {
  return new Response(JSON.stringify(value), {
    status: 422,
    headers: { "content-type": "application/json" },
  });
}

describe("fal content policy response parsing", () => {
  it.each([
    { detail: [{ type: "content_policy_violation" }] },
    { detail: [{ url: "https://docs.fal.ai/errors#content_policy_violation" }] },
    { detail: "Rejected by the content checker" },
    { detail: [{ message: "This request violates the content policy" }] },
  ])("recognizes only established provider signals", async (body) => {
    await expect(readFalContentPolicyFailure(jsonResponse(body))).resolves.toEqual(FAILURE);
  });

  it("keeps malformed, unrelated, and oversized bodies generic", async () => {
    await expect(
      readFalContentPolicyFailure(new Response("not json", { status: 422 })),
    ).resolves.toBeUndefined();
    await expect(
      readFalContentPolicyFailure(jsonResponse({ detail: [{ type: "validation_error" }] })),
    ).resolves.toBeUndefined();
    await expect(
      readFalContentPolicyFailure(
        new Response("x".repeat(FAL_MAX_RESPONSE_BYTES + 1), { status: 422 }),
      ),
    ).resolves.toBeUndefined();
  });
});

describe("fal transport budgets and incomplete reads", () => {
  it("gives only POST 60 seconds and keeps GET/PUT at 15 seconds", async () => {
    const timeout = vi
      .spyOn(AbortSignal, "timeout")
      .mockImplementation(() => new AbortController().signal);
    try {
      const request = createFalHttpClient({
        apiKey: "key",
        fetchImpl: vi.fn().mockResolvedValue(new Response(null, { status: 204 })),
      });
      await request("POST", "/fal-ai/model");
      await request("GET", "/fal-ai/model/requests/id");
      await request("PUT", "/fal-ai/model/requests/id/cancel");
      expect(timeout.mock.calls).toEqual([[60_000], [15_000], [15_000]]);
    } finally {
      timeout.mockRestore();
    }
  });

  it.each(["not JSON", JSON.stringify({ detail: [{}] }), JSON.stringify({ detail: {} })])(
    "recovers an unconfirmed 422 body: %s",
    async (body) => {
      const request = createFalHttpClient({
        apiKey: "key",
        fetchImpl: vi
          .fn()
          .mockResolvedValueOnce(new Response(JSON.stringify({ status: "COMPLETED" })))
          .mockResolvedValueOnce(new Response(body, { status: 422 })),
      });
      await expect(readFalQueueResult(request, "/fal-ai/model/requests/id")).rejects.toThrow();
    },
  );
});
