import { describe, expect, it } from "vitest";
import { videoCoverTimestamp } from "./video-cover.js";

describe("video cover timestamp", () => {
  it("skips the opening half second for short clips", () => {
    expect(videoCoverTimestamp(undefined)).toBe(0.5);
    expect(videoCoverTimestamp(0)).toBe(0.5);
    expect(videoCoverTimestamp(2)).toBe(0.5);
  });

  it("samples about ten percent into longer clips", () => {
    expect(videoCoverTimestamp(8)).toBe(0.8);
    expect(videoCoverTimestamp(30)).toBe(3);
  });

  it("keeps the frame inside the clip", () => {
    expect(videoCoverTimestamp(1)).toBe(0.5);
    expect(videoCoverTimestamp(4)).toBe(0.5);
  });
});
