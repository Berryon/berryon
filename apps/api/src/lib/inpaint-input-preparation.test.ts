import sharp from "sharp";
import { expect, it, vi } from "vitest";

const storage = vi.hoisted(() => {
  vi.resetModules();
  return { read: vi.fn(), upload: vi.fn() };
});
vi.mock("./r2", () => ({ readR2Bytes: storage.read, uploadToR2: storage.upload }));

import { prepareInpaintInputs } from "./inpaint-input-preparation";

it("prepares a Workflow result for legacy Inpaint with binary PNG and transparent edit pixels", async () => {
  const source = await sharp({ create: { width: 2, height: 1, channels: 3, background: "red" } })
    .webp()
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
  expect(output.imageData).toContain("generation-prepared/task/legacy/");
  expect(storage.read.mock.calls[0]).toEqual([
    "generation-results/task/attempt/0",
    20 * 1024 * 1024,
  ]);
  const image = storage.upload.mock.calls[0]![0].data;
  const convertedMask = storage.upload.mock.calls[1]![0].data;
  expect(Buffer.isBuffer(image)).toBe(true);
  expect((await sharp(image).metadata()).format).toBe("png");
  const pixels = await sharp(convertedMask).raw().toBuffer();
  expect([pixels[3], pixels[7]]).toEqual([0, 255]);
});
