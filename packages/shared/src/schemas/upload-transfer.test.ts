import { expect, it } from "vitest";
import { uploadTransferSchema } from "./upload-transfer";

const sample = { kind: "image", route: "direct", outcome: "ok", bytes: 1, durationMs: 0 };

it("accepts bounded anonymous transfer metrics", () => {
  expect(uploadTransferSchema.parse(sample)).toEqual(sample);
  expect(
    uploadTransferSchema.parse({
      ...sample,
      bytes: 1024 ** 3,
      durationMs: 86_400_000,
      relayFailure: "network",
    }),
  ).toMatchObject({ relayFailure: "network" });
});

it.each([
  { bytes: 0 },
  { bytes: 1.5 },
  { bytes: 1024 ** 3 + 1 },
  { durationMs: -1 },
  { durationMs: 86_400_001 },
  { route: "other" },
  { outcome: "slow" },
  { relayFailure: "timeout" },
  { kind: "unknown" },
  { userId: "123" },
  { url: "https://example.com" },
  { filename: "original.jpg" },
  { ip: "127.0.0.1" },
])("rejects invalid or identifying fields %j", (fields) => {
  expect(uploadTransferSchema.safeParse({ ...sample, ...fields }).success).toBe(false);
});
