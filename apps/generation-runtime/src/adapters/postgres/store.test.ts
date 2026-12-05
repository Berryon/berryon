import { calculateBackoffMs } from "@repo/generation-core";
import { describe, expect, it } from "vitest";
import { resolveProviderLane } from "../../config/provider-lanes";
import type { PostgresClient } from "../../outbox/repository";
import type { PreparedAttempt, WorkflowTaskRecord } from "../../workflow/contracts";
import {
  buildProviderSubmissionInput,
  canonicalJson,
  PostgresWorkflowStore,
  sha256Json,
} from "./store";

const task = (requestPayload: unknown): WorkflowTaskRecord => ({
  taskId: "00000000-0000-4000-8000-000000000001",
  status: "queued",
  provider: "fal",
  providerModel: "nano-banana-2",
  requestPayload,
  stateVersion: 0,
  cancellationRequestedAt: null,
});

describe("Postgres workflow store pure invariants", () => {
  it("canonicalizes object key order without changing array order", async () => {
    expect(canonicalJson({ b: 2, a: { d: true, c: ["x", 1] } })).toBe(
      '{"a":{"c":["x",1],"d":true},"b":2}',
    );
    await expect(sha256Json({ b: 2, a: 1 })).resolves.toBe(await sha256Json({ a: 1, b: 2 }));
    await expect(sha256Json({ a: [1, 2] })).resolves.not.toBe(await sha256Json({ a: [2, 1] }));
  });

  it("fingerprints the normalized first-provider input and keeps prompt out of errors", () => {
    const prepared = buildProviderSubmissionInput(
      task({
        operation: "generate",
        payload: {
          prompt: "a private prompt",
          aspectRatio: "1:1",
          imageSize: "1K",
          numberOfImages: 1,
        },
      }),
    );
    expect(prepared).toEqual({
      endpoint: "fal-ai/nano-banana-2",
      input: {
        prompt: "a private prompt",
        num_images: 1,
        aspect_ratio: "1:1",
        resolution: "1K",
        output_format: "png",
        limit_generations: true,
      },
    });
    expect(() =>
      buildProviderSubmissionInput(
        task({
          operation: "generate",
          payload: {
            prompt: "a private prompt",
            referenceImages: ["https://example.com/ref.png"],
          },
        }),
      ),
    ).toThrow("invalid_generation_input");
  });

  it("creates and closes one injected client for each public call", async () => {
    const closed: Array<{ timeout?: number }> = [];
    const createClient = () => {
      const client = Object.assign((() => Promise.resolve([])) as unknown as PostgresClient, {
        unsafe: async () => [],
        end: async (options: { timeout?: number }) => {
          closed.push(options);
        },
      }) as PostgresClient;
      return client;
    };
    const store = new PostgresWorkflowStore(createClient);

    await expect(store.loadTask("00000000-0000-4000-8000-000000000001")).resolves.toBeNull();
    await store.releaseLane({
      laneKey: "fal",
      attemptId: "00000000-0000-4000-8000-000000000002",
      leaseToken: "lease-token",
      expiresAtMs: 1,
    });

    expect(closed).toEqual([{ timeout: 1 }, { timeout: 1 }]);
  });

  it.each(["earlier task", "full lane"])(
    "backs off repeated admission denial for a %s independently of provider polls",
    async (reason) => {
      const current = {
        ...task({}),
        priority: 0,
        createdAt: "2026-10-14T00:00:00.000Z",
        deletedAt: null,
      };
      const attempt: PreparedAttempt = {
        attemptId: "00000000-0000-4000-8000-000000000002",
        attemptNumber: 1,
        submissionKey: "submission",
        providerEndpoint: "fal-ai/nano-banana-2",
        inputFingerprint: "a".repeat(64),
        providerRequestId: null,
        providerDeadlineAt: "2099-01-01T00:00:00.000Z",
        status: "prepared",
        pollCount: 0,
      };
      const lane = resolveProviderLane(current.provider, current.providerModel);
      const client: PostgresClient = Object.assign(
        (async (template: TemplateStringsArray) => {
          const query = template.join("?");
          if (query.includes("SELECT candidate.id"))
            return reason === "earlier task" ? [{ taskId: "earlier" }] : [];
          if (query.includes("COUNT(*)")) return [{ activeLeaseCount: lane.maxActiveAttempts }];
          if (query.includes("pg_advisory_xact_lock") || query.includes("DELETE FROM")) return [];
          throw new Error("unexpected lane query");
        }) as unknown as PostgresClient,
        {
          unsafe: async (query: string) => {
            if (query.includes("FROM generation_tasks")) return [current];
            if (query.includes("FROM generation_attempts")) return [attempt];
            if (query.includes("FROM generation_lane_leases")) return [];
            throw new Error("unexpected lane write");
          },
          begin: async (work: (transaction: PostgresClient) => Promise<unknown>) => work(client),
          end: async () => undefined,
        },
      ) as PostgresClient;
      const store = new PostgresWorkflowStore(() => client);
      const delays: number[] = [];
      for (let waitNumber = 0; waitNumber < 8; waitNumber += 1) {
        const decision = await store.acquireLane(current, attempt, waitNumber);
        expect(decision.kind).toBe("wait");
        if (decision.kind !== "wait") throw new Error("expected admission denial");
        delays.push(decision.backoffMs);
        expect(decision.backoffMs).toBe(
          calculateBackoffMs(waitNumber, {
            ...lane.admissionBackoff,
            seed: `${current.taskId}:${attempt.attemptId}`,
          }),
        );
      }
      expect(delays[1]).toBeGreaterThan(delays[0]);
      expect(delays[2]).toBeGreaterThan(delays[1]);
      expect(delays[3]).toBeGreaterThan(delays[2]);
      expect(delays[7]).toBe(delays[6]);
      expect(Math.max(...delays)).toBeLessThanOrEqual(lane.admissionBackoff.maxMs);
      expect(attempt.pollCount).toBe(0);
      attempt.pollCount = 100;
      await expect(store.acquireLane(current, attempt, 2)).resolves.toEqual({
        kind: "wait",
        backoffMs: delays[2],
      });
      expect(attempt.pollCount).toBe(100);
    },
  );
});
