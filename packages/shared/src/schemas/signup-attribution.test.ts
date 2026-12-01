import { expect, it } from "vitest";
import { captureSignupAttributionSchema, signupAttributionSchema } from "./signup-attribution";

it("keeps attribution bounded and missing evidence explicit", () => {
  const firstTouch = {
    landingPath: "/image-resizer",
    source: "chatgpt",
    medium: "referral",
    utmSource: null,
    utmMedium: null,
    utmCampaign: null,
    utmContent: null,
  };
  expect(captureSignupAttributionSchema.safeParse({ firstTouch }).success).toBe(true);
  expect(
    captureSignupAttributionSchema.safeParse({
      firstTouch: { ...firstTouch, landingPath: "/app" },
    }).success,
  ).toBe(true);
  for (const unsafe of [
    { ...firstTouch, landingPath: "/review-project/private-token" },
    { ...firstTouch, source: "customer@example.com" },
    { ...firstTouch, utmCampaign: "private prompt" },
    { ...firstTouch, referrer: "https://example.com/?secret=value" },
  ]) {
    expect(captureSignupAttributionSchema.safeParse({ firstTouch: unsafe }).success).toBe(false);
  }
  expect(
    captureSignupAttributionSchema.safeParse({ firstTouch, capturedAt: "2026-10-09T00:00:00Z" })
      .success,
  ).toBe(false);
  expect(
    signupAttributionSchema.safeParse({
      version: 1,
      firstTouch: null,
      capturedAt: null,
      method: "email_otp",
    }).success,
  ).toBe(true);
});
