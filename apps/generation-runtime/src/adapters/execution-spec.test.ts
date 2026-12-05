import type { GenerationAdapterKind } from "@repo/generation-core";
import { afterEach, describe, expect, it, vi } from "vitest";
import { resolveProviderLane } from "../config/provider-lanes";
import type { PreparedAttempt, WorkflowTaskRecord } from "../workflow/contracts";
import { buildProviderSubmissionInput, createProviderRouter } from "./provider-router";

const adapters: [GenerationAdapterKind, string][] = [
  ["fal-image", "future/image"],
  ["fal-tool-image", "future/tool"],
  ["fal-decompose", "future/layers"],
  ["fal-expand", "future/expand"],
  ["apimart-image", "v1/images/generations"],
  ["apimart-midjourney", "v1/midjourney/generations"],
  ["apimart-video", "v1/videos/generations"],
  ["apimart-decompose", "v1/images/generations"],
];

afterEach(() => vi.unstubAllGlobals());

describe("compiled provider execution", () => {
  it.each(adapters)(
    "executes %s without knowing the product model",
    async (adapterKind, endpoint) => {
      const provider = adapterKind.startsWith("fal-") ? "fal" : "apimart";
      const input = { model: "future-provider-model", new_provider_option: { strength: 7 } };
      const task: WorkflowTaskRecord = {
        taskId: "task",
        status: "queued",
        provider,
        providerModel: "unknown-product-model",
        requestPayload: { executionSpec: { version: 1, adapterKind, endpoint, input } },
        stateVersion: 0,
        cancellationRequestedAt: null,
      };
      const attempt = {
        providerEndpoint: endpoint,
        providerRequestId: "request",
      } as PreparedAttempt;
      const fetchImpl = vi.fn(async (_url: unknown, init?: RequestInit) => {
        if (init?.method === "POST") {
          return Response.json(
            provider === "fal" ? { request_id: "request" } : { data: [{ task_id: "request" }] },
          );
        }
        return Response.json(
          provider === "fal" ? { status: "IN_QUEUE" } : { data: { status: "pending" } },
        );
      });
      vi.stubGlobal("fetch", fetchImpl);
      const router = createProviderRouter({ falApiKey: "fake", apimartApiKey: "fake" });
      expect(buildProviderSubmissionInput(task)).toEqual({ endpoint, input });
      await router.validateSubmission?.({ task, attempt });
      await expect(router.submit({ task, attempt })).resolves.toEqual({
        kind: "accepted",
        providerRequestId: "request",
      });
      expect(JSON.parse(fetchImpl.mock.calls[0]![1]!.body as string)).toEqual(input);
      expect(fetchImpl.mock.calls[0]![0]).toBe(
        `${provider === "fal" ? "https://queue.fal.run" : "https://api.apimart.ai"}/${endpoint}`,
      );
      await expect(router.status({ task, attempt })).resolves.toEqual({ kind: "pending" });
      await expect(router.cancel({ task, attempt })).resolves.toBe(
        provider === "fal" ? "cancelled" : "not_supported",
      );
      expect(resolveProviderLane(provider, task.providerModel, task.requestPayload)).toMatchObject({
        laneKey: provider,
        providerEndpoint: endpoint,
        maxActiveAttempts: provider === "fal" ? 10 : 500,
        providerDeadlineMs: adapterKind === "apimart-video" ? 1_200_000 : 600_000,
      });
      await expect(
        router.submit({ task, attempt: { ...attempt, providerEndpoint: "wrong/endpoint" } }),
      ).rejects.toThrow();
    },
  );

  it("fails closed for a provider/spec mismatch", () => {
    expect(() =>
      buildProviderSubmissionInput({
        provider: "fal",
        requestPayload: {
          executionSpec: {
            version: 1,
            adapterKind: "apimart-image",
            endpoint: "v1/images/generations",
            input: {},
          },
        },
      } as WorkflowTaskRecord),
    ).toThrow("does not match");
  });
});
