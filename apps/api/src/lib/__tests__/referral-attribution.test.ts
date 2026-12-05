import { generateCookie } from "hono/cookie";
import { parseCookie } from "undici";
import { afterEach, describe, expect, it, vi } from "vitest";
import {
  getClearLegacyReferralAttributionCookieOptions,
  getClearReferralAttributionCookieOptions,
  getReferralAttributionCookieOptions,
  REFERRAL_ATTRIBUTION_COOKIE,
  readReferralAttributionCookie,
} from "../referral-attribution";

afterEach(() => vi.unstubAllEnvs());

describe("referral attribution cookie", () => {
  it.each(["development", "production"])(
    "preserves cookie protections and lifetime in %s",
    (environment) => {
      vi.stubEnv("NODE_ENV", environment);

      const cookie = parseCookie(
        generateCookie(
          REFERRAL_ATTRIBUTION_COOKIE,
          "ABC123XY",
          getReferralAttributionCookieOptions(),
        ),
      );

      expect(cookie).toMatchObject({
        name: REFERRAL_ATTRIBUTION_COOKIE,
        value: "ABC123XY",
        path: "/api",
        httpOnly: true,
        sameSite: "Lax",
        maxAge: 7 * 24 * 60 * 60,
      });
      expect(cookie?.domain).toBeUndefined();
      expect(Boolean(cookie?.secure)).toBe(environment === "production");

      for (const [options, path] of [
        [getClearReferralAttributionCookieOptions(), "/api"],
        [getClearLegacyReferralAttributionCookieOptions(), "/api/auth"],
      ] as const) {
        const clearedCookie = parseCookie(generateCookie(REFERRAL_ATTRIBUTION_COOKIE, "", options));
        expect(clearedCookie).toMatchObject({
          name: REFERRAL_ATTRIBUTION_COOKIE,
          value: "",
          path,
          maxAge: 0,
          httpOnly: true,
          sameSite: "Lax",
        });
        expect(clearedCookie?.domain).toBeUndefined();
        expect(Boolean(clearedCookie?.secure)).toBe(environment === "production");
      }
    },
  );

  it("reads and normalizes the referral code from cookie headers", () => {
    const headers = new Headers({
      cookie: `other=value; ${REFERRAL_ATTRIBUTION_COOKIE}=abc123xy`,
    });

    expect(readReferralAttributionCookie(headers)).toBe("ABC123XY");
  });

  it("returns null when the attribution cookie is absent", () => {
    const headers = new Headers({ cookie: "other=value" });

    expect(readReferralAttributionCookie(headers)).toBeNull();
  });
});
