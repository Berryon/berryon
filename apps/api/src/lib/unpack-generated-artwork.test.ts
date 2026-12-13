import sharp from "sharp";
import { expect, it, vi } from "vitest";
import { unpackGeneratedArtwork } from "./unpack-generated-artwork";

const { upload, remove } = vi.hoisted(() => ({ upload: vi.fn(), remove: vi.fn() }));
vi.mock("./media-byok-context", () => ({
  getActiveFalApiKey: () => "configured",
  getFalClient: () => ({ storage: { upload } }),
}));
vi.mock("./fal-ai", () => ({ removeFalBackground: remove }));

it("stages an opaque embedded subject and sends a resource URL for background removal", async () => {
  const png = await sharp({ create: { width: 16, height: 16, channels: 3, background: "red" } })
    .png()
    .toBuffer();
  const url = "https://fal.media/subject.png";
  upload.mockResolvedValue(url);
  remove.mockResolvedValue({ imageData: png });
  await unpackGeneratedArtwork(
    `<svg width="100" height="100"><image width="16" height="16" href="data:image/png;base64,${png.toString("base64")}"/></svg>`,
  );
  expect(upload).toHaveBeenCalledWith(expect.objectContaining({ type: "image/png" }));
  expect(remove).toHaveBeenCalledWith({ imageData: url });
});
