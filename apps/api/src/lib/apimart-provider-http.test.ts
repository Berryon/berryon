import { describe, expect, it, vi } from "vitest";
import {
  ApimartTimeoutError,
  fetchWithTimeout,
  readTimedResponseBody,
  readTimedResponseJson,
  type ProviderFetch,
  type ProviderFetchInit,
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
    const timed = await fetchWithTimeout(fetchFn, "https://provider.example/x", {}, budget(Date.now() + 60_000));

    await expect(
      readTimedResponseBody(timed, {
        requestTimeoutMs: 50,
        deadlineMs: Date.now() + 60_000,
        label: "stalled-body",
      }),
    ).rejects.toThrow(ApimartTimeoutError);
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
      fetchWithTimeout(fetchFn, "https://provider.example/x", {}, { ...budget(Date.now() + 60_000), requestTimeoutMs: 30 }),
    ).rejects.toThrow(ApimartTimeoutError);
  });

  it("parses a JSON body through the timed read", async () => {
    const fetchFn: ProviderFetch = async () =>
      new Response(JSON.stringify({ code: 200, data: [{ task_id: "t-1" }] }), {
        status: 200,
        headers: { "content-type": "application/json" },
      });
    const timed = await fetchWithTimeout(fetchFn, "https://provider.example/x", {}, budget(Date.now() + 60_000));
    const json = await readTimedResponseJson(timed, budget(Date.now() + 60_000));
    expect(json).toEqual({ code: 200, data: [{ task_id: "t-1" }] });
  });
});
