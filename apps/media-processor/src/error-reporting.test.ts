import { afterEach, expect, it, vi } from "vitest";
import { MediaProcessorService } from "./index";

vi.mock("cloudflare:workers", () => ({
  WorkerEntrypoint: class {
    constructor(
      protected ctx: ExecutionContext,
      protected env: Env,
    ) {}
  },
}));
vi.mock("@cloudflare/containers", () => ({ ContainerProxy: class {}, Container: class {} }));

const dsn = "https://0123456789abcdef0123456789abcdef@o1.ingest.sentry.io/1234";
const taskId = "00000000-0000-4000-8000-000000000002";
afterEach(() => vi.unstubAllGlobals());

it.each(["input", "result"] as const)(
  "reports %s RPC processing failures off the response path",
  async (purpose) => {
    const pending: Promise<unknown>[] = [];
    const original = new Error("private R2 key and customer URL");
    const service = new MediaProcessorService(
      { waitUntil: (p: Promise<unknown>) => pending.push(p) } as unknown as ExecutionContext,
      {
        SENTRY_DSN: dsn,
        MEDIA_SOURCE_ALLOWLIST: "customer.invalid",
        MEDIA_BUCKET: {
          head: async () => {
            throw original;
          },
        },
      } as unknown as Env,
    );
    const send = vi.fn<typeof fetch>().mockResolvedValue(new Response());
    vi.stubGlobal("fetch", send);
    const input = {
      taskId,
      attemptId: "internal-only",
      purpose,
      outputs: [
        {
          mediaType: "image",
          index: 0,
          sourceUrl: "https://customer.invalid/media?secret=private",
        },
      ],
    };
    await expect(service.materialize(input)).rejects.toBe(original);
    await expect(service.materialize(input)).rejects.toBe(original);
    await Promise.all(pending);
    expect(send).toHaveBeenCalledTimes(2);
    const events = send.mock.calls.map(([, options]) => {
      expect(options?.redirect).toBe("manual");
      const body = String(options?.body);
      expect(body).not.toMatch(/customer|private|secret|internal-only|R2 key|https:/);
      return JSON.parse(body.split("\n")[2]);
    });
    expect(events[0].tags).toEqual({
      service: "media-processor",
      stage: `process-${purpose}`,
      task_id: taskId,
    });
    expect(events[0].event_id).toBe(events[1].event_id);
  },
);

it("keeps invalid media identifiers and raw input out of the event", async () => {
  const pending: Promise<unknown>[] = [];
  const service = new MediaProcessorService(
    { waitUntil: (p: Promise<unknown>) => pending.push(p) } as unknown as ExecutionContext,
    { SENTRY_DSN: dsn } as Env,
  );
  const send = vi.fn<typeof fetch>().mockRejectedValue(new Error("offline"));
  vi.stubGlobal("fetch", send);
  await expect(service.materialize({ taskId: "customer-secret" })).rejects.toThrow();
  await Promise.all(pending);
  const body = String(send.mock.calls[0][1]?.body);
  expect(body).toContain("validate-media");
  expect(body).not.toMatch(/customer-secret|task_id/);
});
