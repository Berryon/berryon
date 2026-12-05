import { describe, expect, it } from "vitest";
import { isAutomaticLayerize, quoteLayerize, readLayerizeBilling } from "./settlement-layerize";
import type { SettlementTaskRow } from "./settlement-types";

function task(overrides: Partial<SettlementTaskRow> = {}): SettlementTaskRow {
  return {
    taskId: "00000000-0000-4000-8000-000000000601",
    projectId: "00000000-0000-4000-8000-000000000602",
    userId: "user-1",
    type: "image_generate",
    source: "ui",
    status: "running",
    provider: "apimart",
    providerModel: "seedream-5-pro",
    requestPayload: {
      operation: "decompose",
      metadata: { layerizeBilling: { complimentary: false, userChargeCap: 32 } },
      payload: { imageUrl: "https://img.berryon.ai/source.png", mode: "fast" },
    },
    stateVersion: 1,
    cancellationRequestedAt: null,
    creditsReserved: 32,
    creditsFromDaily: 0,
    creditsFromSubscription: 0,
    creditsFromPermanent: 32,
    creditsReservationStatus: "reserved",
    createdAt: new Date("2026-08-18T00:00:00.000Z"),
    errorCode: null,
    deletedAt: null,
    ...overrides,
  };
}

describe("layerize settlement", () => {
  it("excludes Bria from Seedream per-layer and complimentary settlement", () => {
    expect(
      isAutomaticLayerize(
        task({ provider: "fal", providerModel: "bria-ad-delayer", creditsReserved: 40 }),
      ),
    ).toBe(false);
  });
  it("quotes actual layers and returns the unused part of the user cap", () => {
    const quote = quoteLayerize(task(), 2);

    expect(quote).toMatchObject({
      actualLayerCount: 2,
      providerCostCredits: 10,
      reservedCredits: 32,
      actualCredits: 10,
      refundedCredits: 22,
      sponsoredCredits: 0,
      complimentary: false,
    });
  });

  it("caps the user charge while recording provider sponsorship", () => {
    const quote = quoteLayerize(task(), 9);

    expect(quote).toMatchObject({
      actualLayerCount: 9,
      providerCostCredits: 42,
      reservedCredits: 32,
      actualCredits: 32,
      refundedCredits: 0,
      sponsoredCredits: 10,
    });
  });

  it("keeps the complimentary offer at zero user charge", () => {
    const complimentaryTask = task({
      creditsReserved: 0,
      creditsFromPermanent: 0,
      requestPayload: {
        operation: "decompose",
        metadata: { layerizeBilling: { complimentary: true, userChargeCap: 0 } },
        payload: { imageUrl: "https://img.berryon.ai/source.png", mode: "quality" },
      },
    });

    expect(readLayerizeBilling(complimentaryTask.requestPayload)).toEqual({
      complimentary: true,
      userChargeCap: 0,
    });
    expect(quoteLayerize(complimentaryTask, 2)).toMatchObject({
      actualCredits: 0,
      refundedCredits: 0,
      complimentary: true,
    });
  });

  it("only enables the automatic settlement for Seedream layerize", () => {
    expect(isAutomaticLayerize(task())).toBe(true);
    expect(isAutomaticLayerize(task({ providerModel: "nano-banana-2" }))).toBe(false);
    expect(
      isAutomaticLayerize(task({ requestPayload: { operation: "generate", payload: {} } })),
    ).toBe(false);
  });
});
