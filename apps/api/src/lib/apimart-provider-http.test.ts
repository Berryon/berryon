import { describe, expect, it, vi } from "vitest";
import {
  ApimartTimeoutError,
  fetchWithTimeout,
  type ProviderFetch,
  readTimedResponseBody,
  readTimedResponseJson,
} from "./apimart-provider-http";

const budget = (deadlineMs: number) => ({
  requestTimeoutMs: 30_000,
  deadlineMs,
  label: "test",
});

describe("APIMart provider HTTP timeouts", () => {
  it("rejects the body read when the provider sends headers then stalls the body", async () => {
    // A Response whose body stream never yields (headers arrive, body hangs).
    const stalled = new ReadableStream({
      start(controller) {
        // Never enqueue or close: simulates a provider that accepted the
        // request, sent headers, and then stopped sending body bytes.
        void controller;
      },
    });
    const fetchFn: ProviderFetch = async () => new Response(stalled);
    const timed = await fetchWithTimeout(
      fetchFn,
      "https://provider.example/x",
      {},
      budget(Date.now() + 60_000),
    );

    await expect(
      readTimedResponseBody(timed, {
        requestTimeoutMs: 50,
        deadlineMs: Date.now() + 60_000,
        label: "stalled-body",
      }),
    ).rejects.toThrow(ApimartTimeoutError);
  });

  it("enforces the request ceiling across headers and body reads", async () => {
    vi.useFakeTimers();
    try {
      const stalled = new ReadableStream({
        start(controller) {
          void controller;
        },
      });
      const fetchFn: ProviderFetch = (_, init) =>
        new Promise((resolve, reject) => {
          const headerTimer = setTimeout(() => resolve(new Response(stalled)), 40);
          init?.signal?.addEventListener("abort", () => {
            clearTimeout(headerTimer);
            reject(Object.assign(new Error("aborted"), { name: "AbortError" }));
          });
        });
      const deadlineMs = Date.now() + 1_000;
      const timedRequest = fetchWithTimeout(
        fetchFn,
        "https://provider.example/x",
        {},
        { requestTimeoutMs: 50, deadlineMs, label: "request" },
      );

      await vi.advanceTimersByTimeAsync(40);
      const timed = await timedRequest;
      let outcome: "pending" | "rejected" = "pending";
      const read = readTimedResponseBody(timed, {
        requestTimeoutMs: 50,
        deadlineMs,
        label: "request-body",
      });
      void read.then(
        () => undefined,
        () => {
          outcome = "rejected";
        },
      );

      await vi.advanceTimersByTimeAsync(10);
      expect(outcome).toBe("rejected");
    } finally {
      vi.useRealTimers();
    }
  });

  it("rejects with a timeout when the request deadline is already exhausted", async () => {
    const fetchFn: ProviderFetch = async () => new Response("{}");
    await expect(
      fetchWithTimeout(fetchFn, "https://provider.example/x", {}, budget(Date.now() - 1)),
    ).rejects.toThrow(ApimartTimeoutError);
  });

  it("aborts the request when the request-level ceiling is hit", async () => {
    const fetchFn: ProviderFetch = (_, init) =>
      new Promise((_resolve, reject) => {
        const signal = init?.signal;
        if (signal) {
          signal.addEventListener("abort", () => {
            reject(Object.assign(new Error("aborted"), { name: "AbortError" }));
          });
        }
      });
    await expect(
      fetchWithTimeout(
        fetchFn,
        "https://provider.example/x",
        {},
        { ...budget(Date.now() + 60_000), requestTimeoutMs: 30 },
      ),
    ).rejects.toThrow(ApimartTimeoutError);
  });

  it("gives a large inline upload time to finish but keeps the task deadline", async () => {
    const small = { ...budget(Date.now() + 60_000), requestTimeoutMs: 1 };
    const send: ProviderFetch = (_url, init) =>
      new Promise((resolve, reject) => {
        const timer = setTimeout(() => resolve(new Response("{}")), 40);
        init?.signal?.addEventListener("abort", () => {
          clearTimeout(timer);
          reject(new DOMException("aborted", "AbortError"));
        });
      });
    const upload = { method: "POST", body: "a".repeat(16 * 1_000) };
    await expect(fetchWithTimeout(send, "https://provider.example/x", {}, small)).rejects.toThrow(
      ApimartTimeoutError,
    );
    await expect(
      fetchWithTimeout(send, "https://provider.example/x", upload, small),
    ).resolves.toBeDefined();
    await expect(
      fetchWithTimeout(send, "https://provider.example/x", upload, {
        ...small,
        deadlineMs: Date.now() + 5,
      }),
    ).rejects.toThrow(ApimartTimeoutError);
  });

  it("parses a JSON body through the timed read", async () => {
    const fetchFn: ProviderFetch = async () =>
      new Response(JSON.stringify({ code: 200, data: [{ task_id: "t-1" }] }), {
        status: 200,
        headers: { "content-type": "application/json" },
      });
    const timed = await fetchWithTimeout(
      fetchFn,
      "https://provider.example/x",
      {},
      budget(Date.now() + 60_000),
    );
    const json = await readTimedResponseJson(timed, budget(Date.now() + 60_000));
    expect(json).toEqual({ code: 200, data: [{ task_id: "t-1" }] });
  });
});
