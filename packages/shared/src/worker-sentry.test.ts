import { afterEach, describe, expect, it, vi } from "vitest";
import { MEDIA_CDN_HOSTS } from "./media-location";
import { reportWorkerFailure } from "./worker-sentry";

const dsn = "https://0123456789abcdef0123456789abcdef@o1.ingest.us.sentry.io/1234";
const taskUuid = "00000000-0000-4000-8000-000000000001";

afterEach(() => {
  vi.unstubAllGlobals();
});

function stubSentryFetch() {
  const send = vi.fn<typeof fetch>().mockResolvedValue(new Response(null, { status: 200 }));
  vi.stubGlobal("fetch", send);
  return send;
}

function parseSentEvent(send: ReturnType<typeof stubSentryFetch>, index = 0) {
  const body = String(send.mock.calls[index]?.[1]?.body ?? "");
  const [headerLine, , eventLine] = body.split("\n");
  return {
    header: JSON.parse(headerLine) as { event_id: string },
    event: JSON.parse(eventLine) as {
      event_id: string;
      timestamp: number;
      release?: string;
      fingerprint: string[];
      tags: Record<string, unknown>;
    },
    rawBody: body,
  };
}

describe("reportWorkerFailure", () => {
  it("keeps task UUID deterministic event_id, [service, stage] fingerprint, and origin=task", async () => {
    const send = stubSentryFetch();
    await reportWorkerFailure(dsn, {
      service: "generation-runtime",
      stage: "submission",
      taskId: taskUuid.toUpperCase(),
      model: "seedream-5-pro",
    });
    await reportWorkerFailure(dsn, {
      service: "generation-runtime",
      stage: "submission",
      taskId: taskUuid,
      model: "seedream-5-pro",
    });

    expect(send).toHaveBeenCalledTimes(2);
    const first = parseSentEvent(send, 0);
    const second = parseSentEvent(send, 1);

    expect(first.event.event_id).toBe(second.event.event_id);
    expect(first.event.event_id).toMatch(/^[a-f0-9]{32}$/);
    expect(first.header.event_id).toBe(first.event.event_id);
    expect(first.event.fingerprint).toEqual(["generation-runtime", "submission"]);
    expect(first.event.tags).toEqual({
      service: "generation-runtime",
      stage: "submission",
      origin: "task",
      model: "seedream-5-pro",
      task_id: taskUuid.toUpperCase(),
    });
    expect(first.event.release).toBeUndefined();
  });

  it("isolates canary failures when detected via origin=canary or taskId=media-input-canary", async () => {
    const send = stubSentryFetch();
    const host = MEDIA_CDN_HOSTS[0];

    await reportWorkerFailure(dsn, {
      service: "media-processor",
      stage: "process-input",
      origin: "canary",
      canaryHost: host,
      model: "seedream-5-pro",
      taskId: taskUuid,
    });
    await reportWorkerFailure(dsn, {
      service: "media-processor",
      stage: "process-input",
      taskId: "media-input-canary",
      canaryHost: host,
    });

    expect(send).toHaveBeenCalledTimes(2);
    const byOrigin = parseSentEvent(send, 0);
    const byTaskId = parseSentEvent(send, 1);

    for (const sent of [byOrigin, byTaskId]) {
      expect(sent.event.fingerprint).toEqual(["media-processor", "canary", "process-input", host]);
      expect(sent.event.tags).toEqual({
        service: "media-processor",
        stage: "process-input",
        origin: "canary",
        canary_host: host,
      });
      expect(sent.rawBody).not.toContain("task_id");
      expect(sent.rawBody).not.toContain("seedream-5-pro");
      expect(sent.rawBody).not.toContain(taskUuid);
    }
  });

  it("coalesces canary events within the same UTC hour bucket per host and separates across hours/hosts", async () => {
    const send = stubSentryFetch();
    const hour1Start = Date.UTC(2026, 11, 5, 10, 0, 0);
    const hour1End = hour1Start + 3_599_999;
    const hour2Start = hour1Start + 3_600_000;

    await reportWorkerFailure(dsn, {
      service: "media-processor",
      stage: "process-input",
      taskId: "media-input-canary",
      canaryHost: "cdn.berryon.ai",
      now: new Date(hour1Start),
    });
    await reportWorkerFailure(dsn, {
      service: "media-processor",
      stage: "process-input",
      taskId: "media-input-canary",
      canaryHost: "cdn.berryon.ai",
      now: hour1End,
    });
    await reportWorkerFailure(dsn, {
      service: "media-processor",
      stage: "process-input",
      taskId: "media-input-canary",
      canaryHost: "cdn.berryon.ai",
      now: hour2Start,
    });
    await reportWorkerFailure(dsn, {
      service: "media-processor",
      stage: "process-input",
      taskId: "media-input-canary",
      canaryHost: "media.berryon.art",
      now: hour1Start,
    });

    expect(send).toHaveBeenCalledTimes(4);
    const sameHourA = parseSentEvent(send, 0);
    const sameHourB = parseSentEvent(send, 1);
    const nextHour = parseSentEvent(send, 2);
    const otherHost = parseSentEvent(send, 3);

    expect(sameHourA.event.event_id).toBe(sameHourB.event.event_id);
    expect(sameHourA.event.event_id).toMatch(/^[a-f0-9]{32}$/);
    expect(nextHour.event.event_id).not.toBe(sameHourA.event.event_id);
    expect(otherHost.event.event_id).not.toBe(sameHourA.event.event_id);
    expect(sameHourA.event.timestamp).toBe(hour1Start / 1000);
  });

  it("rejects non-allowlisted canaryHost and omits canary_host from fingerprint and tags", async () => {
    const send = stubSentryFetch();

    await reportWorkerFailure(dsn, {
      service: "media-processor",
      stage: "process-input",
      taskId: "media-input-canary",
      canaryHost: "customer.secret.invalid",
    });

    const sent = parseSentEvent(send, 0);
    expect(sent.event.fingerprint).toEqual(["media-processor", "canary", "process-input"]);
    expect(sent.event.tags).toEqual({
      service: "media-processor",
      stage: "process-input",
      origin: "canary",
    });
    expect(sent.rawBody).not.toContain("customer.secret.invalid");
  });

  it("validates release against the allowlist and strips invalid or secret-bearing values", async () => {
    const send = stubSentryFetch();

    await reportWorkerFailure(dsn, {
      service: "generation-runtime",
      stage: "workflow",
      taskId: taskUuid,
      release: "  berryon-worker@2026.12.05+abc_123  ",
    });
    await reportWorkerFailure(dsn, {
      service: "generation-runtime",
      stage: "workflow",
      taskId: taskUuid,
      release: "release with spaces",
    });
    await reportWorkerFailure(dsn, {
      service: "generation-runtime",
      stage: "workflow",
      taskId: taskUuid,
      release: "https://user:secret@example.com?token=123",
    });
    await reportWorkerFailure(dsn, {
      service: "generation-runtime",
      stage: "workflow",
      taskId: taskUuid,
      release: "https://user:secret@example.com/path",
    });
    await reportWorkerFailure(dsn, {
      service: "generation-runtime",
      stage: "workflow",
      taskId: taskUuid,
      release: "   ",
    });
    await reportWorkerFailure(dsn, {
      service: "generation-runtime",
      stage: "workflow",
      taskId: taskUuid,
      release: "a".repeat(129),
    });

    expect(send).toHaveBeenCalledTimes(6);
    expect(parseSentEvent(send, 0).event.release).toBe("berryon-worker@2026.12.05+abc_123");
    for (const index of [1, 2, 3, 4, 5]) {
      const sent = parseSentEvent(send, index);
      expect(sent.event.release).toBeUndefined();
      expect(sent.rawBody).not.toContain("secret");
      expect(sent.rawBody).not.toContain("spaces");
    }
  });
});
