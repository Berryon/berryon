import sharp from "sharp";
import { expect, it, vi } from "vitest";

const storage = vi.hoisted(() => {
  vi.resetModules();
  return { read: vi.fn(), upload: vi.fn() };
});
vi.mock("./r2", () => ({ readR2Bytes: storage.read, uploadToR2: storage.upload }));

import { prepareInpaintInputs, prepareReferenceImages } from "./inpaint-input-preparation";

it("normalizes WebP and GIF references to real PNGs with stable retry URLs", async () => {
  storage.read.mockReset();
  storage.upload.mockReset();
  const input = sharp({ create: { width: 4, height: 3, channels: 4, background: "red" } });
  const webp = await input.clone().webp().toBuffer();
  const gif = await input.clone().gif().toBuffer();
  storage.read.mockImplementation(async (key: string) => (key.endsWith(".gif") ? gif : webp));
  storage.upload.mockImplementation(async ({ key }: { key: string }) => ({
    url: `https://img.berryon.art/${key}`,
  }));
  const references = [
    "https://img.berryon.art/users/owner/a.webp",
    "https://img.berryon.art/users/owner/b.gif",
  ];
  const result = await prepareReferenceImages(references, "task");
  expect(await prepareReferenceImages(references, "task")).toEqual(result);
  expect(references[0]).toMatch(/a.webp$/);
  for (const [uploaded] of storage.upload.mock.calls) {
    expect(uploaded.contentType).toBe("image/png");
    expect(await sharp(uploaded.data).metadata()).toMatchObject({
      format: "png",
      width: 4,
      height: 3,
    });
  }
  storage.read.mockReset();
  storage.upload.mockReset();
});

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
