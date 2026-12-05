import { createHmac, timingSafeEqual } from "node:crypto";
import { describe, expect, it, vi } from "vitest";
import type { TimingSafeCrypto } from "../security/service-token";
import type { PreparedAttempt, WorkflowTaskRecord } from "../workflow/contracts";
import {
  APIMART_CALLBACK_MAX_BYTES,
  createApimartWebhookUrl,
  handleApimartWebhook,
} from "./apimart";

const secret = "apimart-callback-test-secret-at-least-32-bytes";
const task = {
  taskId: "00000000-0000-4000-8000-000000000801",
  provider: "apimart",
} as WorkflowTaskRecord;
const attempt = {
  attemptId: "00000000-0000-4000-8000-000000000802",
} as PreparedAttempt;
const cryptoImpl: TimingSafeCrypto = {
  subtle: {
    digest: (algorithm, data) => crypto.subtle.digest(algorithm, data),
    timingSafeEqual: (a, b) => timingSafeEqual(new Uint8Array(a), new Uint8Array(b)),
  },
};
async function callbackUrl() {
  return `${await createApimartWebhookUrl("https://runtime.example", secret, { task, attempt })}/callback`;
}
function request(url: string, body: unknown = { id: "task_apimart-123", status: "completed" }) {
  return new Request(url, { method: "POST", body: JSON.stringify(body) });
}
function options() {
  return { secret, cryptoImpl, recordReceipt: vi.fn().mockResolvedValue("accepted") };
}

describe("APIMart signed callback ingress", () => {
  it("creates a deterministic attempt-bound base URL for APIMart's /callback suffix", async () => {
    const url = await callbackUrl();
    expect(await callbackUrl()).toBe(url);
    expect(url).toMatch(/\/provider-callback\/apimart\/.+\/[a-f0-9]{64}\/callback$/);
    expect(url).not.toContain(secret);
    const token = createHmac("sha256", secret)
      .update(`berryon:apimart:callback:v1\n${task.taskId}\n${attempt.attemptId}`)
      .digest("hex");
    expect(url).toContain(`/${token}/callback`);
  });

  it.each([
    "http://runtime.example",
    "https://u:p@runtime.example",
    "https://runtime.example/path",
  ])("rejects an invalid configured origin %s", async (base) => {
    await expect(createApimartWebhookUrl(base, secret, { task, attempt })).rejects.toThrow();
  });

  it("persists only the identity hint and waits for persistence before returning 202", async () => {
    const opts = options();
    let persist: (() => void) | undefined;
    opts.recordReceipt.mockImplementation(
      () =>
        new Promise<string>((resolve) => {
          persist = () => resolve("accepted");
        }),
    );
    const response = handleApimartWebhook(
      request(await callbackUrl(), {
        id: "task_apimart-123",
        status: "completed",
        result: { images: [{ url: "https://untrusted.example/output.png" }] },
      }),
      opts,
    );
    await vi.waitFor(() => expect(persist).toBeDefined());
    let completed = false;
    void response.then(() => {
      completed = true;
    });
    expect(completed).toBe(false);
    persist!();
    expect((await response).status).toBe(202);
    expect(opts.recordReceipt).toHaveBeenCalledExactlyOnceWith({
      taskId: task.taskId,
      attemptId: attempt.attemptId,
      providerRequestId: "task_apimart-123",
    });
  });

  it("rejects a wrong secret or tampered task/attempt target before persistence", async () => {
    const url = await callbackUrl();
    for (const modifiedUrl of [
      url.replace(task.taskId, "00000000-0000-4000-8000-000000000803"),
      url.replace(attempt.attemptId, "00000000-0000-4000-8000-000000000804"),
    ]) {
      const opts = options();
      expect((await handleApimartWebhook(request(modifiedUrl), opts)).status).toBe(401);
      expect(opts.recordReceipt).not.toHaveBeenCalled();
    }
    const opts = { ...options(), secret: `${secret}-wrong` };
    expect((await handleApimartWebhook(request(url), opts)).status).toBe(401);
    expect(opts.recordReceipt).not.toHaveBeenCalled();
  });

  it("rejects malformed UUIDs before database access", async () => {
    const opts = options();
    const url = (await callbackUrl()).replace(task.taskId, "not-a-uuid");
    expect((await handleApimartWebhook(request(url), opts)).status).toBe(400);
    expect(opts.recordReceipt).not.toHaveBeenCalled();
  });

  it.each([
    { id: "bad/id", status: "completed" },
    { id: "x".repeat(257), status: "completed" },
    { id: "abc", status: "running" },
    { id: 123, status: "completed" },
  ])("rejects malformed receipts", async (body) => {
    const opts = options();
    expect((await handleApimartWebhook(request(await callbackUrl(), body), opts)).status).toBe(400);
    expect(opts.recordReceipt).not.toHaveBeenCalled();
  });

  it("enforces the byte limit on streamed bodies without trusting content-length", async () => {
    const opts = options();
    const cancelled = vi.fn();
    const chunk = new TextEncoder().encode("界".repeat(APIMART_CALLBACK_MAX_BYTES / 2));
    const body = new ReadableStream<Uint8Array>({
      start(controller) {
        controller.enqueue(chunk);
      },
      cancel: cancelled,
    });
    const req = new Request(await callbackUrl(), {
      method: "POST",
      headers: { "content-length": "1" },
      body,
      duplex: "half",
    } as RequestInit);
    expect((await handleApimartWebhook(req, opts)).status).toBe(413);
    expect(cancelled).toHaveBeenCalledOnce();
    expect(opts.recordReceipt).not.toHaveBeenCalled();
  });

  it("acknowledges duplicates but returns a conflict for a different receipt identity", async () => {
    const opts = options();
    const url = await callbackUrl();
    expect((await handleApimartWebhook(request(url), opts)).status).toBe(202);
    expect((await handleApimartWebhook(request(url), opts)).status).toBe(202);
    opts.recordReceipt.mockResolvedValue("conflict");
    expect((await handleApimartWebhook(request(url), opts)).status).toBe(409);
  });

  it("returns retryable 503 on database failure without exposing details", async () => {
    const opts = options();
    opts.recordReceipt.mockRejectedValue(new Error("postgres://secret-db-password"));
    const response = await handleApimartWebhook(request(await callbackUrl()), opts);
    expect(response.status).toBe(503);
    expect(await response.text()).not.toContain("password");
  });
});
