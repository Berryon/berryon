import { createHash, createHmac, generateKeyPairSync, sign, timingSafeEqual } from "node:crypto";
import { describe, expect, it, vi } from "vitest";
import type { TimingSafeCrypto } from "../security/service-token";
import type { PreparedAttempt, WorkflowTaskRecord } from "../workflow/contracts";
import { createFalWebhookUrl, FAL_CALLBACK_MAX_BYTES, handleFalWebhook } from "./fal";

const secret = "fal-callback-test-secret-at-least-32-bytes";
const task = {
  taskId: "00000000-0000-4000-8000-000000000801",
  provider: "fal",
} as WorkflowTaskRecord;
const attempt = { attemptId: "00000000-0000-4000-8000-000000000802" } as PreparedAttempt;
const nowMs = Date.parse("2026-09-21T01:00:00Z");
const keyPair = generateKeyPairSync("ed25519");
const publicKey = keyPair.publicKey.export({ format: "jwk" });
const defaultBody = { request_id: "queue-123", gateway_request_id: "retry-456", status: "OK" };
const cryptoImpl: TimingSafeCrypto = {
  subtle: {
    digest: (algorithm, data) => crypto.subtle.digest(algorithm, data),
    timingSafeEqual: (a, b) => timingSafeEqual(new Uint8Array(a), new Uint8Array(b)),
  },
};

function options() {
  return {
    secret,
    cryptoImpl,
    now: vi.fn(() => nowMs),
    fetchImpl: vi.fn<typeof fetch>(async () => Response.json({ keys: [publicKey] })),
    recordReceipt: vi.fn().mockResolvedValue("accepted"),
  };
}
function callbackUrl() {
  return createFalWebhookUrl("https://runtime.example", secret, { task, attempt });
}
async function signedRequest(
  body = JSON.stringify(defaultBody),
  timestamp = nowMs / 1000,
  signingKey = keyPair.privateKey,
) {
  const headers = new Headers({
    "x-fal-webhook-request-id": "delivery-789",
    "x-fal-webhook-user-id": "fal-user",
    "x-fal-webhook-timestamp": String(timestamp),
  });
  const message = [
    headers.get("x-fal-webhook-request-id"),
    headers.get("x-fal-webhook-user-id"),
    String(timestamp),
    createHash("sha256").update(body).digest("hex"),
  ].join("\n");
  headers.set(
    "x-fal-webhook-signature",
    sign(null, Buffer.from(message), signingKey).toString("hex"),
  );
  return new Request(await callbackUrl(), { method: "POST", headers, body });
}

describe("FAL authenticated identity callback", () => {
  it("binds the exact FAL URL to task, attempt, provider and service secret", async () => {
    const token = createHmac("sha256", secret)
      .update(`berryon:fal:callback:v1\n${task.taskId}\n${attempt.attemptId}`)
      .digest("hex");
    expect(await callbackUrl()).toBe(
      `https://runtime.example/provider-callback/fal/${task.taskId}/${attempt.attemptId}/${token}`,
    );
    expect(await callbackUrl()).not.toContain(secret);
    const opts = options();
    for (const changed of [
      (await callbackUrl()).replace(task.taskId, "00000000-0000-4000-8000-000000000803"),
      (await callbackUrl()).replace(attempt.attemptId, "00000000-0000-4000-8000-000000000804"),
      (await callbackUrl()).replace(
        token,
        createHmac("sha256", secret)
          .update(`berryon:apimart:callback:v1\n${task.taskId}\n${attempt.attemptId}`)
          .digest("hex"),
      ),
    ]) {
      expect(
        (await handleFalWebhook(new Request(changed, await signedRequest()), opts)).status,
      ).toBe(401);
    }
    expect(
      (await handleFalWebhook(await signedRequest(), { ...opts, secret: `${secret}-wrong` }))
        .status,
    ).toBe(401);
    expect(opts.fetchImpl).not.toHaveBeenCalled();
    expect(opts.recordReceipt).not.toHaveBeenCalled();
  });

  it.each([
    "http://runtime.example",
    "https://u:p@runtime.example",
    "https://runtime.example/path",
    "https://runtime.example?token=1",
    "https://runtime.example#fragment",
  ])("rejects invalid callback origins: %s", async (base) => {
    await expect(createFalWebhookUrl(base, secret, { task, attempt })).rejects.toThrow();
  });

  it("rejects an APIMart task, weak secret, malformed target and APIMart-style suffix", async () => {
    await expect(
      createFalWebhookUrl("https://runtime.example", secret, {
        task: { ...task, provider: "apimart" },
        attempt,
      }),
    ).rejects.toThrow();
    await expect(
      createFalWebhookUrl("https://runtime.example", "weak", { task, attempt }),
    ).rejects.toThrow();
    const opts = options();
    expect(
      (
        await handleFalWebhook(
          new Request((await callbackUrl()).replace(task.taskId, "bad-id"), await signedRequest()),
          opts,
        )
      ).status,
    ).toBe(400);
    expect(
      (
        await handleFalWebhook(
          new Request(`${await callbackUrl()}/callback`, await signedRequest()),
          opts,
        )
      ).status,
    ).toBe(404);
    expect((await handleFalWebhook(new Request(await callbackUrl()), opts)).status).toBe(404);
    expect(opts.recordReceipt).not.toHaveBeenCalled();
  });

  it.each(["OK", "ERROR"])(
    "verifies signed raw bytes and persists only queue identity for %s",
    async (status) => {
      const opts = options();
      const body = JSON.stringify(
        {
          ...defaultBody,
          status,
          payload: { url: "https://untrusted.example/private", prompt: "图像" },
        },
        null,
        2,
      );
      expect((await handleFalWebhook(await signedRequest(body), opts)).status).toBe(202);
      expect(opts.recordReceipt).toHaveBeenCalledExactlyOnceWith({
        taskId: task.taskId,
        attemptId: attempt.attemptId,
        providerRequestId: "queue-123",
      });
      expect(opts.fetchImpl).toHaveBeenCalledExactlyOnceWith(
        "https://rest.fal.ai/.well-known/jwks.json",
        expect.objectContaining({ redirect: "error", signal: expect.any(AbortSignal) }),
      );
    },
  );

  it("does not acknowledge before the receipt commit", async () => {
    const opts = options();
    let persist: (() => void) | undefined;
    opts.recordReceipt.mockImplementation(
      () =>
        new Promise<string>((resolve) => {
          persist = () => resolve("accepted");
        }),
    );
    let finished = false;
    const response = handleFalWebhook(await signedRequest(), opts).then((result) => {
      finished = true;
      return result;
    });
    await vi.waitFor(() => expect(persist).toBeDefined());
    expect(finished).toBe(false);
    persist!();
    expect((await response).status).toBe(202);
  });

  it.each(["request-id", "user-id", "timestamp", "signature"])(
    "rejects missing signed header %s",
    async (header) => {
      const opts = options();
      const request = await signedRequest();
      request.headers.delete(`x-fal-webhook-${header}`);
      expect((await handleFalWebhook(request, opts)).status).toBe(401);
      expect(opts.fetchImpl).not.toHaveBeenCalled();
      expect(opts.recordReceipt).not.toHaveBeenCalled();
    },
  );

  it.each([-301, 301])(
    "rejects timestamps outside the freshness window (%s seconds)",
    async (offset) => {
      const opts = options();
      expect(
        (await handleFalWebhook(await signedRequest(undefined, nowMs / 1000 + offset), opts))
          .status,
      ).toBe(401);
      expect(opts.fetchImpl).not.toHaveBeenCalled();
    },
  );

  it.each([-300, 300])("accepts the documented timestamp boundary (%s seconds)", async (offset) => {
    expect(
      (await handleFalWebhook(await signedRequest(undefined, nowMs / 1000 + offset), options()))
        .status,
    ).toBe(202);
  });

  it.each(["request-id", "user-id", "timestamp", "signature", "body"])(
    "rejects tampered signed %s",
    async (part) => {
      const opts = options();
      let request = await signedRequest();
      if (part === "body")
        request = new Request(request.url, {
          method: "POST",
          headers: request.headers,
          body: JSON.stringify({ ...defaultBody, request_id: "other" }),
        });
      else if (part === "timestamp")
        request.headers.set(`x-fal-webhook-${part}`, String(nowMs / 1000 + 1));
      else if (part === "signature") request.headers.set(`x-fal-webhook-${part}`, "0".repeat(128));
      else request.headers.set(`x-fal-webhook-${part}`, "tampered");
      expect((await handleFalWebhook(request, opts)).status).toBe(401);
      expect(opts.recordReceipt).not.toHaveBeenCalled();
    },
  );

  it.each(["NaN", "1e10", "", "123junk"])(
    "rejects malformed timestamp %s before fetching keys",
    async (timestamp) => {
      const request = await signedRequest();
      request.headers.set("x-fal-webhook-timestamp", timestamp);
      const opts = options();
      expect((await handleFalWebhook(request, opts)).status).toBe(401);
      expect(opts.fetchImpl).not.toHaveBeenCalled();
    },
  );

  it.each(["", "a".repeat(127), "g".repeat(128)])(
    "rejects malformed signature before network access: %s",
    async (signature) => {
      const opts = options();
      const request = await signedRequest();
      request.headers.set("x-fal-webhook-signature", signature);
      expect((await handleFalWebhook(request, opts)).status).toBe(401);
      expect(opts.fetchImpl).not.toHaveBeenCalled();
      expect(opts.recordReceipt).not.toHaveBeenCalled();
    },
  );

  it.each([
    "{}",
    "not-json",
    JSON.stringify({ ...defaultBody, request_id: "" }),
    JSON.stringify({ ...defaultBody, request_id: "a".repeat(257) }),
    JSON.stringify({ ...defaultBody, request_id: "bad/id" }),
    JSON.stringify({ ...defaultBody, status: "IN_PROGRESS" }),
  ])("rejects malformed signed receipts: %s", async (body) => {
    const opts = options();
    expect((await handleFalWebhook(await signedRequest(body), opts)).status).toBe(400);
    expect(opts.recordReceipt).not.toHaveBeenCalled();
  });

  it("rejects oversized streamed bytes despite a false content-length", async () => {
    const opts = options();
    const cancelled = vi.fn();
    const body = new ReadableStream<Uint8Array>({
      start(controller) {
        controller.enqueue(new TextEncoder().encode("界".repeat(FAL_CALLBACK_MAX_BYTES / 2)));
      },
      cancel: cancelled,
    });
    const signed = await signedRequest();
    signed.headers.set("content-length", "1");
    const request = new Request(signed.url, {
      method: "POST",
      headers: signed.headers,
      body,
      duplex: "half",
    } as RequestInit);
    expect((await handleFalWebhook(request, opts)).status).toBe(413);
    expect(cancelled).toHaveBeenCalledOnce();
    expect(opts.fetchImpl).not.toHaveBeenCalled();
    expect(opts.recordReceipt).not.toHaveBeenCalled();
  });

  it("uses any valid rotation key, caches for only one hour, then refreshes", async () => {
    const opts = options();
    opts.fetchImpl.mockImplementation(async () =>
      Response.json({
        keys: [
          { x: "bad" },
          generateKeyPairSync("ed25519").publicKey.export({ format: "jwk" }),
          publicKey,
        ],
      }),
    );
    expect((await handleFalWebhook(await signedRequest(), opts)).status).toBe(202);
    expect((await handleFalWebhook(await signedRequest(), opts)).status).toBe(202);
    expect(opts.fetchImpl).toHaveBeenCalledTimes(1);
    opts.now.mockReturnValue(nowMs + 60 * 60 * 1000);
    expect(
      (
        await handleFalWebhook(
          await signedRequest(undefined, (nowMs + 60 * 60 * 1000) / 1000),
          opts,
        )
      ).status,
    ).toBe(202);
    expect(opts.fetchImpl).toHaveBeenCalledTimes(2);
  });

  it.each(["network", "invalid", "oversized", "http"])(
    "fails closed when JWKS is unavailable (%s)",
    async (failure) => {
      const opts = options();
      opts.fetchImpl.mockImplementation(async () => {
        if (failure === "network") throw new Error("sensitive-network-details");
        if (failure === "oversized") return new Response("x".repeat(64 * 1024 + 1));
        if (failure === "http") return new Response("sensitive-http-details", { status: 500 });
        return Response.json({ keys: [{ x: "bad" }] });
      });
      const response = await handleFalWebhook(await signedRequest(), opts);
      expect(response.status).toBe(503);
      expect(await response.text()).not.toContain("sensitive");
      expect(opts.recordReceipt).not.toHaveBeenCalled();
    },
  );

  it("refreshes cached keys once on signature mismatch so provider rotation is recoverable immediately", async () => {
    const opts = options();
    expect((await handleFalWebhook(await signedRequest(), opts)).status).toBe(202);
    const rotated = generateKeyPairSync("ed25519");
    opts.fetchImpl.mockImplementation(async () =>
      Response.json({ keys: [rotated.publicKey.export({ format: "jwk" })] }),
    );
    expect(
      (await handleFalWebhook(await signedRequest(undefined, undefined, rotated.privateKey), opts))
        .status,
    ).toBe(202);
    expect(opts.fetchImpl).toHaveBeenCalledTimes(2);
    opts.recordReceipt.mockClear();
    expect((await handleFalWebhook(await signedRequest(), opts)).status).toBe(401);
    expect(opts.fetchImpl).toHaveBeenCalledTimes(3);
    expect(opts.recordReceipt).not.toHaveBeenCalled();
  });

  it("bounds key retrieval to five seconds and fails closed on an abort", async () => {
    const timeout = vi
      .spyOn(AbortSignal, "timeout")
      .mockReturnValue(
        AbortSignal.abort(new DOMException("private-timeout-details", "TimeoutError")),
      );
    const opts = options();
    opts.fetchImpl.mockImplementation(async (_url, init) => {
      init?.signal?.throwIfAborted();
      return Response.json({ keys: [publicKey] });
    });
    try {
      const response = await handleFalWebhook(await signedRequest(), opts);
      expect(response.status).toBe(503);
      expect(timeout).toHaveBeenCalledExactlyOnceWith(5_000);
      expect(await response.text()).not.toContain("private");
      expect(opts.recordReceipt).not.toHaveBeenCalled();
    } finally {
      timeout.mockRestore();
    }
  });

  it("acknowledges duplicate identities and maps conflicts, missing targets and persistence failure", async () => {
    const opts = options();
    expect((await handleFalWebhook(await signedRequest(), opts)).status).toBe(202);
    expect((await handleFalWebhook(await signedRequest(), opts)).status).toBe(202);
    opts.recordReceipt.mockResolvedValue("conflict");
    expect((await handleFalWebhook(await signedRequest(), opts)).status).toBe(409);
    opts.recordReceipt.mockResolvedValue("not_found");
    expect((await handleFalWebhook(await signedRequest(), opts)).status).toBe(404);
    opts.recordReceipt.mockRejectedValue(new Error("postgres://secret-password"));
    const response = await handleFalWebhook(await signedRequest(), opts);
    expect(response.status).toBe(503);
    expect(await response.text()).not.toContain("password");
  });
});
