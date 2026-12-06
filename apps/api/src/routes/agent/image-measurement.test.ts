import sharp from "sharp";
import { beforeEach, expect, it, vi } from "vitest";
import { assertMediaResourceAccess } from "../../lib/media-resource-access";
import { readR2Bytes } from "../../lib/r2";
import { measureReference, regionSchema } from "./image-measurement";

vi.mock("../../lib/media-resource-access", () => ({
  assertMediaResourceAccess: vi.fn(),
  mediaResourceKey: () => "image",
}));
vi.mock("../../lib/r2", () => ({ readR2Bytes: vi.fn() }));
beforeEach(() => vi.resetAllMocks());
const url = "https://img.berryon.ai/image";
it("reports visible palette shares, relative luminance and a regional D65 median", async () => {
  const bytes = await sharp(
    Buffer.from([255, 0, 0, 255, 255, 0, 0, 255, 0, 0, 255, 255, 0, 255, 0, 0]),
    { raw: { width: 4, height: 1, channels: 4 } },
  )
    .png()
    .toBuffer();
  vi.mocked(readR2Bytes).mockResolvedValue(bytes);
  const facts = await measureReference("user", url, { x: 0.5, y: 0, w: 0.5, h: 1 });
  expect(facts).toMatchObject({
    width: 4,
    height: 1,
    format: "png",
    hasAlpha: true,
    fileSizeBytes: bytes.length,
    palette: [
      { hex: "#ff0000", share: 2 / 3 },
      { hex: "#0000ff", share: 1 / 3 },
    ],
    region: { medianColor: { hex: "#0000ff" }, averageLuminance: 0.0722 },
  });
  expect(facts.region?.medianColor?.lab.l).toBeCloseTo(32.3, 2);
  expect(facts.averageLuminance).toBeCloseTo((2 * 0.2126 + 0.0722) / 3);
  expect(assertMediaResourceAccess).toHaveBeenCalledWith("user", [url]);
});
it.each([
  { x: -1, y: 0, w: 1, h: 1 },
  { x: 0.5, y: 0, w: 1, h: 1 },
  { x: 0, y: 0, w: 1, h: 0 },
])("rejects invalid normalized rectangle %o", (region) => {
  expect(regionSchema.safeParse(region).success).toBe(false);
});
it("rejects inaccessible media before reading bytes", async () => {
  vi.mocked(assertMediaResourceAccess).mockRejectedValue(new Error("Denied"));
  await expect(measureReference("user", url, undefined)).rejects.toThrow("Denied");
  expect(readR2Bytes).not.toHaveBeenCalled();
});
it.each(["Uploaded image exceeds size limit", "R2 read timed out"])(
  "propagates the bounded reader failure %s",
  async (message) => {
    const signal = new AbortController().signal;
    vi.mocked(readR2Bytes).mockRejectedValue(new Error(message));
    await expect(measureReference("user", url, undefined, signal)).rejects.toThrow(message);
    expect(readR2Bytes).toHaveBeenCalledWith("image", 32 * 1024 * 1024, signal);
  },
);
