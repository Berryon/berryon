import sharp from "sharp";
import { expect, it, vi } from "vitest";

const storage = vi.hoisted(() => {
  vi.resetModules();
  return { read: vi.fn(), upload: vi.fn() };
});
vi.mock("./r2", () => ({ uploadToR2: storage.upload }));
vi.mock("./image-buffer", () => ({ resolveImageToBuffer: storage.read }));

import { prepareInpaintInputs } from "./inpaint-input-preparation";

it.each(["jpeg", "png", "webp"] as const)(
  "keeps the %s source and only converts the edit mask to PNG",
  async (format) => {
    vi.clearAllMocks();
    const source = await sharp({ create: { width: 2, height: 1, channels: 3, background: "red" } })
      .toFormat(format)
      .toBuffer();
    const mask = await sharp(Buffer.from([255, 255, 255, 0, 0, 0]), {
      raw: { width: 2, height: 1, channels: 3 },
    })
      .png()
      .toBuffer();
    storage.read.mockImplementation(async (key: string) =>
      key.endsWith("mask.png") ? mask : source,
    );
    storage.upload.mockImplementation(async ({ key }: { key: string }) => ({
      url: `https://img.berryon.art/${key}`,
    }));
    const output = await prepareInpaintInputs(
      "https://media.berryon.art/generation-results/task/attempt/0",
      "https://img.berryon.art/users/owner/media-inputs/mask.png",
      "task",
    );
    expect(output.imageData).toBe("https://media.berryon.art/generation-results/task/attempt/0");
    expect(storage.read.mock.calls[0]).toEqual([
      "https://media.berryon.art/generation-results/task/attempt/0",
    ]);
    expect(storage.upload).toHaveBeenCalledTimes(1);
    const convertedMask = storage.upload.mock.calls[0]![0].data;
    expect(storage.upload.mock.calls[0]![0].contentType).toBe("image/png");
    expect((await sharp(convertedMask).metadata()).format).toBe("png");
    const pixels = await sharp(convertedMask).raw().toBuffer();
    expect([pixels[3], pixels[7]]).toEqual([0, 255]);
  },
);
