import { afterEach, expect, it, vi } from "vitest";
import { resolveApimartMediaUrl } from "./apimart-media-upload";
import * as storage from "./r2";

afterEach(() => {
  vi.unstubAllEnvs();
  vi.restoreAllMocks();
});

it("leaves already public media untouched", async () => {
  const requestJson = vi.fn();
  const url = "https://img.berryon.ai/projects/p/images/file.jpg";
  expect(
    await resolveApimartMediaUrl(url, "image", {
      apiKey: "fixture",
      baseUrl: "https://example.com",
      requestJson,
    }),
  ).toBe(url);
  expect(requestJson).not.toHaveBeenCalled();
});

it("rejects a staging response that points back to the Docker host", async () => {
  const origin = "http://localhost:8080/media";
  vi.stubEnv("SELF_HOST_MODE", "true");
  vi.stubEnv("S3_PUBLIC_URL", origin);
  const url = `${origin}/assets/input.wav`;
  const requestJson = vi.fn().mockResolvedValue({ url });
  vi.spyOn(storage, "readR2Bytes").mockResolvedValue(Buffer.from("audio"));
  await expect(
    resolveApimartMediaUrl(url, "audio", {
      apiKey: "fixture",
      baseUrl: "https://example.com",
      requestJson,
    }),
  ).rejects.toThrow(/public URL/);
  expect(requestJson).toHaveBeenCalledTimes(1);
});
