import { describe, expect, it } from "vitest";
import { renderVideoCoverFrame, videoCoverTimestamp } from "./video-cover";

describe("internal-media video-cover", () => {
  it("computes clamped seek timestamps across short, long, and unknown durations", () => {
    expect(videoCoverTimestamp(undefined)).toBe(0.5);
    expect(videoCoverTimestamp(0)).toBe(0.5);
    expect(videoCoverTimestamp(2)).toBe(0.5);
    expect(videoCoverTimestamp(12)).toBe(1.2);
    expect(videoCoverTimestamp(0.2)).toBe(0.5);
  });

  it("returns null gracefully when decoding invalid video bytes", async () => {
    const cover = await renderVideoCoverFrame(new Uint8Array([1, 2, 3, 4]), 2, 1_000);
    expect(cover).toBeNull();
  });
});
