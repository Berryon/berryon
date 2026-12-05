import { afterEach, describe, expect, it, vi } from "vitest";
import type { GenerationWorkflowPorts } from "./contracts";
import { withWorkflowErrorReporting } from "./error-reporting";
import { parseGenerationWorkflowParams } from "./payload";
import { runGenerationWorkflow, type WorkflowStepRunner } from "./run";

const dsn = "https://0123456789abcdef0123456789abcdef@o1.ingest.us.sentry.io/1234";
const taskId = "00000000-0000-4000-8000-000000000001";
const step: WorkflowStepRunner = {
  do: (_name, _policy, callback) => callback(),
  sleep: async () => {},
};

afterEach(() => vi.unstubAllGlobals());

describe("Sentry at the Workflow recovery boundary", () => {
  it.each([
    ["02-prepare-attempt", "prepare-attempt"],
    ["02-prepare-media-inputs", "prepare-inputs"],
    ["03-acquire-provider-lane-0002", "acquire-lane"],
    ["04-mark-running", "mark-running"],
  ])("observes the caught %s failure after settlement", async (name, stage) => {
    const send = vi.fn(async () => new Response(null, { status: 200 }));
    vi.stubGlobal("fetch", send);
    const result = await withWorkflowErrorReporting(step, dsn, taskId, async (observed) => {
      await observed.do("01-load-task", {}, async () => ({
        providerModel: "seedream-5-pro",
        requestPayload: { prompt: "private-prompt" },
      }));
      const original = new Error("https://customer.invalid/private?signature=secret");
      await expect(
        observed.do(name, {}, async () => {
          throw original;
        }),
      ).rejects.toBe(original);
      expect(send).not.toHaveBeenCalled();
      return { status: "failed", refunded: true };
    });
    expect(result).toEqual({ status: "failed", refunded: true });
    expect(send).toHaveBeenCalledTimes(1);
    const [url, options] = send.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toBe("https://o1.ingest.us.sentry.io/api/1234/envelope/");
    const body = String(options.body);
    expect(body).not.toMatch(/private|secret|customer|https:|0123456789abcdef/);
    expect(JSON.parse(body.split("\n")[2]).tags).toEqual({
      service: "generation-runtime",
      stage,
      model: "seedream-5-pro",
      task_id: taskId,
    });
  });

  it("preserves actual pre-submission recovery if Sentry is offline", async () => {
    const reconcileFailure = vi.fn().mockResolvedValue({ taskId, status: "failed" });
    const submit = vi.fn();
    const ports = {
      store: {
        loadTask: async () => ({
          taskId,
          status: "queued",
          providerModel: "not-a-registry-model",
          stateVersion: 0,
          cancellationRequestedAt: null,
          requestPayload: { operation: "decompose", inputPreparation: "media-v1" },
        }),
        getLatestAttempt: async () => null,
        prepareAttempt: async () => ({ attemptId: taskId, status: "prepared" }),
      },
      inputPreparer: {
        prepare: async () => {
          throw new Error("customer-prompt");
        },
      },
      provider: { submit },
      settlement: { reconcileFailure },
    } as unknown as GenerationWorkflowPorts;
    const send = vi.fn<typeof fetch>().mockRejectedValue(new Error("offline"));
    vi.stubGlobal("fetch", send);
    const result = await withWorkflowErrorReporting(step, dsn, taskId, (observed) =>
      runGenerationWorkflow(
        { taskId, schemaVersion: 1 },
        taskId,
        observed,
        ports,
        parseGenerationWorkflowParams,
      ),
    );
    expect(result).toEqual({ taskId, status: "failed" });
    expect(reconcileFailure).toHaveBeenCalledOnce();
    expect(submit).not.toHaveBeenCalled();
    const body = String(send.mock.calls[0][1]?.body);
    expect(body).toContain("prepare-inputs");
    expect(body).not.toMatch(/customer-prompt|not-a-registry-model/);
  });

  it("keeps successful retries and pending polls quiet", async () => {
    const send = vi.fn();
    vi.stubGlobal("fetch", send);
    const retryOnce: WorkflowStepRunner = {
      ...step,
      do: async (_name, _policy, fn) => {
        try {
          return await fn();
        } catch {
          return fn();
        }
      },
    };
    const read = vi.fn().mockRejectedValueOnce(new Error("retry")).mockResolvedValue("pending");
    await withWorkflowErrorReporting(retryOnce, dsn, taskId, async (observed) => {
      for (const name of ["07-poll-provider-0000", "07-poll-provider-0001"]) {
        expect(await observed.do(name, {}, read)).toBe("pending");
      }
    });
    expect(send).not.toHaveBeenCalled();
  });

  it("preserves the original exception when the telemetry checkpoint fails", async () => {
    const original = new Error("terminal");
    const broken: WorkflowStepRunner = {
      ...step,
      do: async () => {
        throw new Error("checkpoint");
      },
    };
    await expect(
      withWorkflowErrorReporting(broken, dsn, taskId, async () => {
        throw original;
      }),
    ).rejects.toBe(original);
  });
});
