import type { FlowAgentNodeSnapshot } from "@repo/shared";
import sharp from "sharp";
import { beforeEach, expect, it, vi } from "vitest";
import { renderVideoStoryboard } from "../../lib/internal-media/video-storyboard";
import { assertMediaResourceAccess } from "../../lib/media-resource-access";
import { readR2Bytes } from "../../lib/r2";
import { renderFlowMedia } from "./flow-media-render";

vi.mock("../../lib/media-resource-access", () => ({
  assertMediaResourceAccess: vi.fn(async () => undefined),
  mediaResourceKey: (url: string) => new URL(url).pathname.slice(1),
}));
vi.mock("../../lib/r2", () => ({ readR2Bytes: vi.fn() }));
vi.mock("../../lib/internal-media/video-storyboard", () => ({
  renderVideoStoryboard: vi.fn(async () => Buffer.from("frames")),
}));

const node = (type: "image" | "video", name: string): FlowAgentNodeSnapshot => ({
  id: name,
  type,
  mediaUrl: `https://img.berryon.ai/${name}`,
  revision: "r",
});

beforeEach(() => {
  vi.mocked(readR2Bytes).mockReset();
  vi.mocked(assertMediaResourceAccess).mockReset().mockResolvedValue();
});

it("sends the model a small opaque JPEG of an image node", async () => {
  const large = sharp({
    create: { width: 2048, height: 1024, channels: 4, background: { r: 0, g: 0, b: 0, alpha: 0 } },
  });
  vi.mocked(readR2Bytes).mockResolvedValue(await large.png().toBuffer());
  const view = await renderFlowMedia("user", node("image", "wide.png"));
  expect(await sharp(view).metadata()).toMatchObject({ format: "jpeg", width: 1024, height: 512 });
  expect((await sharp(view).stats()).channels[0]?.mean).toBeGreaterThan(250);
});

it("reads the frames of a video node", async () => {
  vi.mocked(readR2Bytes).mockResolvedValue(Buffer.from("video"));
  const view = await renderFlowMedia("user", node("video", "shot.mp4"));
  expect(view.toString()).toBe("frames");
  expect(renderVideoStoryboard).toHaveBeenCalledWith(Buffer.from("video"), undefined);
});

it.each(["image", "video"] as const)("never reads an %s of another user", async (type) => {
  vi.mocked(assertMediaResourceAccess).mockRejectedValue(new Error("forbidden"));
  await expect(renderFlowMedia("user", node(type, `foreign-${type}`))).rejects.toThrow("forbidden");
  expect(readR2Bytes).not.toHaveBeenCalled();
});
