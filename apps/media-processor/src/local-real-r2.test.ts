import { afterEach, expect, it, vi } from "vitest";
import { createBridgeCapability } from "./capability.js";
import { CAPABILITY_HEADER } from "./contracts.js";
import { MediaProcessorContainer, MediaProcessorService } from "./local-real-r2.js";

vi.mock("./index.js", () => ({
  ContainerProxy: class {},
  MediaProcessorContainer: class {},
  MediaProcessorService: class {},
}));

const key = "generation-results/task/attempt/0";
const bridgeSecret = "test-only-bridge-secret";
const put = vi.fn();
const head = vi.fn();
const deleteObjects = vi.fn();
const env = {
  R2_BRIDGE_SECRET: bridgeSecret,
  MEDIA_BUCKET: { put, head, get: vi.fn(), delete: deleteObjects },
} as unknown as Env;

function write(target = key) {
  vi.stubGlobal("LOCAL_R2_AUDIT_URL", "http://127.0.0.1/test");
  return createBridgeCapability(bridgeSecret, target).then((token) => {
    const request = new Request(`https://media.r2/${target}`, {
      method: "PUT",
      body: "abc",
      headers: {
        [CAPABILITY_HEADER]: token,
        "content-type": "image/png",
        "x-media-meta-media-type": "image",
        "x-media-meta-width": "1",
        "x-media-meta-height": "1",
      },
    });
    return MediaProcessorContainer.outboundByHost!["media.r2"]!(request, env, {} as never);
  });
}

afterEach(() => {
  vi.resetAllMocks();
  vi.unstubAllGlobals();
});

it("journals before a conditional create and records its outcome", async () => {
  const events: string[] = [];
  const digest = "ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad";
  vi.stubGlobal("fetch", async (_url: string, init: RequestInit) => {
    const headers = new Headers(init.headers);
    expect(headers.get("x-audit-key")).toBe(key);
    expect(headers.get("x-audit-size")).toBe("3");
    expect(headers.get("x-audit-sha256")).toBe(digest);
    events.push(headers.get("x-audit-event")!);
    return new Response(null, { status: 204 });
  });
  put.mockImplementation(async (_key, _bytes, options) => {
    expect(options.onlyIf.get("if-none-match")).toBe("*");
    expect(options.sha256).toBe(digest);
    events.push("put");
    return { ...options, size: 3 };
  });
  expect((await write()).status).toBe(204);
  expect(events).toEqual(["attempt", "put", "created"]);
});

it("refuses writes without an audit receipt or outside the generation prefixes", async () => {
  vi.stubGlobal("fetch", vi.fn().mockResolvedValue(new Response(null, { status: 503 })));
  await expect(write()).rejects.toThrow("audit append failed");
  expect((await write("assets/task/attempt/0")).status).toBe(400);
  expect(put).not.toHaveBeenCalled();
});

it("retains real objects on a discard RPC", async () => {
  const service = new MediaProcessorService({} as ExecutionContext, env);
  expect(await service.discard({ taskId: "task", attemptId: "attempt", indexes: [0] })).toEqual({
    status: "discarded",
    deleted: 0,
  });
  expect(deleteObjects).not.toHaveBeenCalled();
});
