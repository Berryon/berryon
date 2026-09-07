import { zValidator } from "@hono/zod-validator";
import { prepareSignupRewardSchema } from "@repo/shared";
import { eq, sql } from "drizzle-orm";
import { Hono } from "hono";
import { setCookie } from "hono/cookie";
import { db } from "../db";
import { user } from "../db/schema";
import {
  getRegistrationEmailBlockReason,
  REGISTRATION_EMAIL_DOMAIN_ERROR,
} from "../lib/email-risk";
import { getClientIp } from "../lib/rate-limit";
import { err, errors, ok } from "../lib/response";
import {
  createPendingSignupRewardEvent,
  getSignupRewardEventCookieOptions,
  SIGNUP_REWARD_EVENT_COOKIE,
} from "../lib/reward-event-service";
import { verifyTurnstileToken } from "../lib/turnstile-service";

const signupRewardsRoute = new Hono().post(
  "/prepare",
  zValidator("json", prepareSignupRewardSchema),
  async (c) => {
    const { email, turnstileToken } = c.req.valid("json");
    if (email && getRegistrationEmailBlockReason(email)) {
      const [existingUser] = await db
        .select({ id: user.id })
        .from(user)
        .where(eq(sql<string>`lower(${user.email})`, email.trim().toLowerCase()))
        .limit(1);
      if (!existingUser) {
        return err(c, 403, REGISTRATION_EMAIL_DOMAIN_ERROR, "EMAIL_DOMAIN_NOT_ALLOWED");
      }
    }

    const remoteIp = getClientIp(c.req.raw.headers);
    const turnstile = await verifyTurnstileToken({
      token: turnstileToken ?? "",
      remoteIp,
      expectedAction: "signup",
    });

    if (turnstile.errorCodes?.includes("internal-error")) {
      return errors.serviceUnavailable(c, "Turnstile verification temporarily unavailable");
    }
    if (!turnstile.success) {
      return errors.badRequest(c, "Invalid signup verification");
    }

    const event = await createPendingSignupRewardEvent({
      email,
      ip: remoteIp,
      turnstile,
    });

    setCookie(c, SIGNUP_REWARD_EVENT_COOKIE, event.id, getSignupRewardEventCookieOptions());

    return ok(c, { prepared: true });
  },
);

export default signupRewardsRoute;
