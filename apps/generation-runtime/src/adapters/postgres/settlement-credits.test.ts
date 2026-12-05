import { describe, expect, it } from "vitest";
import { refundRecordType } from "./settlement-credits";
import type { SettlementTaskRow } from "./settlement-types";

function task(
  requestPayload: unknown,
  type: SettlementTaskRow["type"] = "image_generate",
): SettlementTaskRow {
  return {
    taskId: "00000000-0000-4000-8000-000000000501",
    projectId: null,
    userId: "user-1",
    type,
    source: "ui",
    status: "running",
    provider: "fal",
    providerModel: "nano-banana-2",
    requestPayload,
    stateVersion: 1,
    cancellationRequestedAt: null,
    creditsReserved: 12,
    creditsFromDaily: 0,
    creditsFromSubscription: 0,
    creditsFromPermanent: 12,
    creditsReservationStatus: "reserved",
    createdAt: new Date("2026-08-18T00:00:00.000Z"),
    errorCode: null,
    deletedAt: null,
  };
}

describe("refundRecordType", () => {
  it("uses decompose_refund for a valid tagged decompose payload", () => {
    expect(
      refundRecordType(
        task({
          operation: "decompose",
          payload: { imageUrl: "https://img.berryon.ai/source.png" },
        }),
      ),
    ).toBe("decompose_refund");
  });

  it.each([
    {
      label: "ordinary tagged image",
      payload: {
        operation: "generate",
        payload: {
          prompt: "a berry",
          model: "nano-banana-2",
          aspectRatio: "1:1",
          imageSize: "1K",
          numberOfImages: 1,
        },
      },
    },
    {
      label: "legacy image",
      payload: { prompt: "a berry", model: "nano-banana-2" },
    },
    {
      label: "malformed decompose tag",
      payload: { operation: "decompose", payload: { imageUrl: "not-a-url" } },
    },
  ])("keeps $label on generation_refund", ({ payload }) => {
    expect(refundRecordType(task(payload))).toBe("generation_refund");
  });

  it("keeps video refunds on video_refund", () => {
    expect(
      refundRecordType(
        task(
          { operation: "decompose", payload: { imageUrl: "https://img.berryon.ai/source.png" } },
          "video_generate",
        ),
      ),
    ).toBe("video_refund");
  });
});
