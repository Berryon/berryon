import { ANGLE_MODEL_ID } from "@repo/shared";
import { expect, it, vi } from "vitest";
import { angleFalImage } from "./fal-ai";

const mocks = vi.hoisted(() => ({ subscribe: vi.fn(), download: vi.fn() }));
vi.mock("./media-byok-context", () => ({ getFalClient: () => ({ subscribe: mocks.subscribe }) }));
vi.mock("./fal-ai-utils", () => ({
  resolveToUrl: async () => "https://example.com/input.png",
  downloadFalMedia: mocks.download,
}));
vi.mock("./r2", () => ({}));
vi.mock("./fal-expand-image", () => ({}));
vi.mock("./fal-video-subscribe", () => ({}));
vi.mock("./resolve-upstream-media-url", () => ({}));

it("reports the fal request, downloads the first image, and propagates failed deliveries", async () => {
  const params = {
    projectId: "project",
    imageData: "https://img.berryon.ai/source.png",
    horizontal: -90,
    vertical: -30,
    zoom: 10,
    outputSize: { width: 1312, height: 752 },
    onProviderRequestId: vi.fn(),
  };
  const url = "https://example.com/out.png";
  const imageData = Buffer.from("output");
  mocks.subscribe.mockResolvedValue({
    requestId: "angle-1",
    data: { images: [{ url, width: 1312, height: 736, content_type: "image/png" }] },
  });
  mocks.download.mockResolvedValueOnce(imageData);
  await expect(angleFalImage(params)).resolves.toMatchObject({
    imageData,
    width: 1312,
    height: 736,
    mimeType: "image/png",
  });
  expect(mocks.subscribe).toHaveBeenCalledWith(
    ANGLE_MODEL_ID,
    expect.objectContaining({
      input: expect.objectContaining({
        image_urls: ["https://example.com/input.png"],
        horizontal_angle: 270,
        image_size: params.outputSize,
      }),
      onEnqueue: params.onProviderRequestId,
    }),
  );
  expect(params.onProviderRequestId).toHaveBeenCalledWith("angle-1");
  expect(mocks.download).toHaveBeenCalledWith(url, "image:angle");
  mocks.download.mockRejectedValueOnce(new Error("download failed"));
  await expect(angleFalImage(params)).rejects.toThrow("download failed");
  mocks.subscribe.mockResolvedValueOnce({ data: { images: [] } });
  await expect(angleFalImage(params)).rejects.toThrow("at least one image");
});
