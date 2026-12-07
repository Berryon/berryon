import { stat } from "node:fs/promises";
import { describe, expect, it } from "vitest";
import { probeVideoBytes, VideoProbeTimeoutError } from "./video-probe";

describe("internal-media video-probe", () => {
  it("writes video bytes to a temporary file, probes them, and cleans up", async () => {
    let seenPath = "";
    const meta = await probeVideoBytes(new Uint8Array([0, 1, 2, 3]), 5_000, async (filePath) => {
      seenPath = filePath;
      const info = await stat(filePath);
      expect(info.size).toBe(4);
      return { width: 1280, height: 720, duration: 4.5 };
    });

    expect(meta).toEqual({ width: 1280, height: 720, duration: 4.5 });
    await expect(stat(seenPath)).rejects.toThrow();
  });

  it("exposes 504 status on VideoProbeTimeoutError", () => {
    const err = new VideoProbeTimeoutError();
    expect(err.status).toBe(504);
    expect(err.name).toBe("VideoProbeTimeoutError");
  });
});
