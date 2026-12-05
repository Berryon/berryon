import { S3Client } from "@aws-sdk/client-s3";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { deleteFromR2, headR2Object } from "../r2";

beforeEach(() => {
  vi.stubEnv("R2_ACCOUNT_ID", "fixture-account");
  vi.stubEnv("R2_ACCESS_KEY_ID", "fixture-key");
  vi.stubEnv("R2_SECRET_ACCESS_KEY", "fixture-secret");
});

afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllEnvs();
});

it.each([
  ["HEAD", headR2Object],
  ["DELETE", deleteFromR2],
] as const)(
  "aborts an unresponsive R2 %s request instead of holding admission forever",
  async (_, request) => {
    const controller = new AbortController();
    const timeout = vi.spyOn(AbortSignal, "timeout").mockReturnValue(controller.signal);
    const send = vi.spyOn(S3Client.prototype, "send").mockImplementation((_command, options) => {
      if (
        !options ||
        typeof options !== "object" ||
        !("abortSignal" in options) ||
        !(options.abortSignal instanceof AbortSignal)
      )
        throw new Error("Missing SDK abort signal");
      const signal = options.abortSignal;
      return new Promise((_, reject) => {
        signal.addEventListener("abort", () => reject(signal.reason), { once: true });
      });
    });
    const pending = request("assets/fixture/output.mp4");
    expect(timeout).toHaveBeenCalledWith(30_000);
    expect(send.mock.calls[0][1]).toMatchObject({ abortSignal: controller.signal });
    const rejected = expect(pending).rejects.toThrow("R2 deadline");
    controller.abort(new Error("R2 deadline"));
    await rejected;
  },
);
