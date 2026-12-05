import { zValidator } from "@hono/zod-validator";
import { Hono } from "hono";
import { deleteCookie, setCookie } from "hono/cookie";
import { z } from "zod";
import { getSessionOrMock } from "../lib/mock-session";
import {
  getClearLegacyReferralAttributionCookieOptions,
  getReferralAttributionCookieOptions,
  normalizeReferralAttributionCode,
  REFERRAL_ATTRIBUTION_COOKIE,
} from "../lib/referral-attribution";
import {
  applyReferral,
  getReferralStats,
  referralCodeExists,
  setReferralCode,
} from "../lib/referral-service";
import { errors, ok } from "../lib/response";

const referralRoute = new Hono()
  /**
   * POST /referral/capture
   * Capture a referral code before registration.
   * Public — no auth required.
   */
  .post(
    "/capture",
    zValidator(
      "json",
      z.object({
        code: z.string().min(4).max(16),
      }),
    ),
    async (c) => {
      const { code } = c.req.valid("json");
      const normalizedCode = normalizeReferralAttributionCode(code);

      if (!(await referralCodeExists(normalizedCode))) {
        return errors.badRequest(c, "Invalid referral code");
      }

      setCookie(
        c,
        REFERRAL_ATTRIBUTION_COOKIE,
        normalizedCode,
        getReferralAttributionCookieOptions(),
      );
      // Remove the old, more specific cookie so auth requests cannot prefer its stale code.
      deleteCookie(
        c,
        REFERRAL_ATTRIBUTION_COOKIE,
        getClearLegacyReferralAttributionCookieOptions(),
      );

      return ok(c, { captured: true });
    },
  )

  /**
   * GET /referral/stats
   * Get current user's referral code and stats
   */
  .get("/stats", async (c) => {
    const session = await getSessionOrMock(c);
    if (!session) {
      return errors.unauthorized(c);
    }

    const stats = await getReferralStats(session.user.id);

    // Auto-generate referral code if user doesn't have one yet
    if (!stats.referralCode) {
      const code = await setReferralCode(session.user.id);
      stats.referralCode = code;
    }

    return ok(c, stats);
  })

  /**
   * POST /referral/apply
   * Apply a referral code (for users who signed up without one)
   */
  .post("/apply", async (c) => {
    const session = await getSessionOrMock(c);
    if (!session) {
      return errors.unauthorized(c);
    }

    const body = await c.req.json<{ code: string }>();
    if (!body.code || body.code.length !== 8) {
      return errors.badRequest(c, "Invalid referral code format");
    }

    try {
      await applyReferral(session.user.id, body.code.toUpperCase());
      return ok(c, { applied: true });
    } catch (error) {
      if (error instanceof Error) {
        return errors.badRequest(c, error.message);
      }
      throw error;
    }
  });

export default referralRoute;
