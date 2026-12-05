import { expect, it } from "vitest";
import {
  generationDeliveryDeadlineSql,
  getGenerationDeliveryDeadline,
  isRecoverableDeliveryTimeout,
} from "./delivery-policy";

it("separates image and video customer deadlines from request/cancellation budgets", () => {
  const createdAt = new Date("2026-09-21T10:00:00Z");
  expect(getGenerationDeliveryDeadline(createdAt, "image_generate").toISOString()).toBe(
    "2026-09-21T10:05:00.000Z",
  );
  expect(getGenerationDeliveryDeadline(createdAt, "video_generate").toISOString()).toBe(
    "2026-09-21T10:10:00.000Z",
  );
  expect(getGenerationDeliveryDeadline(createdAt, "video_edit").toISOString()).toBe(
    "2026-09-21T10:10:00.000Z",
  );
  expect(
    getGenerationDeliveryDeadline(createdAt, "image_generate", "kling-v4-long-image").toISOString(),
  ).toBe("2026-09-21T10:20:00.000Z");
  expect(getGenerationDeliveryDeadline(createdAt, "video_generate", "magi-2").toISOString()).toBe(
    "2026-09-21T10:20:00.000Z",
  );
  expect(generationDeliveryDeadlineSql()).toContain("magi-2");
  expect(generationDeliveryDeadlineSql()).toContain("kling-v4-long-image");
  expect(generationDeliveryDeadlineSql()).toContain("INTERVAL '20 minutes'");
  expect(generationDeliveryDeadlineSql("task")).toContain("task.provider_model");
});

it("permits free late delivery only after our refunded timeout, never cancellation/deletion", () => {
  const task = {
    status: "failed",
    errorCode: "generation_delivery_timeout",
    creditsReservationStatus: "refunded",
  };
  expect(isRecoverableDeliveryTimeout(task)).toBe(true);
  for (const extra of [
    { status: "cancelled" },
    { errorCode: "provider_failed" },
    { creditsReservationStatus: "reserved" },
    { cancellationRequestedAt: new Date() },
    { deletedAt: new Date() },
  ]) {
    expect(isRecoverableDeliveryTimeout({ ...task, ...extra })).toBe(false);
  }
});
