import { ANGLE_MODEL_ID, VIDEO_UPSCALE_MODEL } from "@repo/shared";
import sharp from "sharp";
import { afterEach, expect, it, vi } from "vitest";
import * as falUtils from "./fal-ai-utils";
import { credentialFingerprint, getFalClient, runWithUserMediaByok } from "./media-byok-context";
import { getProviderTaskFailure } from "./provider-errors";
import {
  legacyFalEndpoint,
  ProviderResultReader,
  recoveryError,
  supportsProviderRecovery,
  withProviderSignal,
} from "./provider-recovery";

afterEach(() => {
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
  vi.restoreAllMocks();
});

const receipt = {
  credentials: "a".repeat(64),
  requestId: "accepted",
  falEndpoint: "fal-ai/kling-video/v3/pro/image-to-video",
  deadline: new Date(Date.now() + 60000),
};
it("waits for durable acceptance before the SDK's first poll", async () => {
  vi.stubEnv("SELF_HOST_MODE", "true");
  let release!: () => void;
  const persisted = new Promise<void>((resolve) => {
    release = resolve;
  });
  const record = vi.fn(() => persisted);
  const transport = vi
    .fn<typeof fetch>()
    .mockResolvedValueOnce(Response.json({ request_id: "accepted" }))
    .mockResolvedValueOnce(Response.json({ status: "COMPLETED" }))
    .mockResolvedValueOnce(Response.json({}));
  vi.stubGlobal("fetch", transport);
  const run = runWithUserMediaByok({ falApiKey: "personal", onFalAccepted: record }, async () =>
    getFalClient().subscribe(receipt.falEndpoint, { input: { prompt: "cup" } }),
  );
  await vi.waitFor(() => expect(record).toHaveBeenCalledWith("accepted", receipt.falEndpoint));
  expect(transport).toHaveBeenCalledTimes(1);
  release();
  await run;
  expect(transport).toHaveBeenCalledTimes(3);
});

it.each(["video", "image"])(
  "reads fal %s status and result with the original endpoint and no submission",
  async (kind) => {
    vi.stubEnv("SELF_HOST_MODE", "true");
    const media = { url: "https://files.example.org/result" };
    const transport = vi
      .fn<typeof fetch>()
      .mockResolvedValueOnce(Response.json({ status: "COMPLETED" }))
      .mockResolvedValueOnce(Response.json({ video: media, images: [media] }));
    vi.stubGlobal("fetch", transport);
    const output = await sharp({
      create: { width: 321, height: 123, channels: 3, background: "blue" },
    })
      .png()
      .toBuffer();
    vi.spyOn(falUtils, "downloadFalMedia").mockResolvedValueOnce(output);
    const falEndpoint = kind === "image" ? "fal-ai/nano-banana-2/edit" : receipt.falEndpoint;
    const reader = new ProviderResultReader({ ...receipt, falEndpoint });
    await runWithUserMediaByok({ falApiKey: "personal" }, async () => {
      const result =
        kind === "video"
          ? await reader.video("kling-v3-pro", "generation")
          : (
              await reader.images({
                operation: "generate",
                payload: {
                  model: "nano-banana-2",
                  prompt: "cup",
                  aspectRatio: "1:1",
                  imageSize: "1K",
                  numberOfImages: 1,
                  width: 800,
                  height: 600,
                },
              })
            ).images[0];
      if ("videoData" in result) expect(result.videoData).toEqual(output);
      else expect(result).toMatchObject({ imageData: output, width: 321, height: 123 });
    });
    const root =
      "https://queue.fal.run/" +
      falEndpoint.split("/").slice(0, 2).join("/") +
      "/requests/accepted";
    expect(transport.mock.calls.map(([url, init]) => [String(url), init?.method])).toEqual([
      [`${root}/status?logs=0`, "GET"],
      [root, "GET"],
    ]);
  },
);

it("stops an in-flight read at the persisted deadline without cancelling the job", async () => {
  vi.stubEnv("SELF_HOST_MODE", "true");
  const transport = vi.fn<typeof fetch>(() => new Promise(() => {}));
  vi.stubGlobal("fetch", transport);
  const reader = new ProviderResultReader({ ...receipt, deadline: new Date(Date.now() + 200) });
  await runWithUserMediaByok({ falApiKey: "personal" }, async () => {
    const failure = await withProviderSignal(reader.signal, () =>
      reader.video("kling-v3-pro", "generation"),
    ).catch((error) => getProviderTaskFailure(recoveryError(error, reader), { retryable: false }));
    expect(failure).toMatchObject({ errorCode: "TIMEOUT" });
    expect(transport).toHaveBeenCalledTimes(1);
    expect(transport.mock.calls[0][1]?.signal?.aborted).toBe(true);
  });
});

it("distinguishes a rotated key, a changed endpoint and server fallback", async () => {
  vi.stubEnv("SELF_HOST_MODE", "true");
  vi.stubEnv("APIMART_API_KEY", "original");
  const fingerprint = (apimartApiKey?: string, apimartBaseUrl?: string) =>
    runWithUserMediaByok({ apimartApiKey, apimartBaseUrl }, async () =>
      credentialFingerprint("apimart"),
    );
  const id = await fingerprint("original");
  expect(id).toBeTruthy();
  expect(await fingerprint("changed")).not.toBe(id);
  expect(await fingerprint("original", "https://example.org")).not.toBe(id);
  expect(await fingerprint()).not.toBe(id);
});

it("recognizes legacy angle and SeedVR receipts without preparing source media", () => {
  const angle = {
    type: "image_generate",
    provider: "fal",
    providerModel: ANGLE_MODEL_ID,
    requestPayload: { operation: "angle", payload: {} },
  } as const;
  expect(legacyFalEndpoint(angle)).toBe(ANGLE_MODEL_ID);
  expect(supportsProviderRecovery(angle)).toBe(true);
  expect(supportsProviderRecovery({ ...angle, provider: "apimart" })).toBe(false);
  const upscale = {
    type: "video_edit",
    provider: "fal",
    providerModel: VIDEO_UPSCALE_MODEL,
    requestPayload: { tool: "upscale" },
  } as const;
  expect(legacyFalEndpoint(upscale)).toBe(VIDEO_UPSCALE_MODEL);
  expect(supportsProviderRecovery(upscale)).toBe(true);
  expect(supportsProviderRecovery({ ...upscale, requestPayload: { tool: "unknown" } })).toBe(false);
  expect(
    supportsProviderRecovery({
      ...angle,
      requestPayload: { operation: "decompose", payload: { model: "qwen-layered" } },
    }),
  ).toBe(false);
});
