import { zValidator } from "@hono/zod-validator";
import { prepareSignupRewardSchema } from "@repo/shared";
import { Hono } from "hono";
import { setCookie } from "hono/cookie";
import { ensureDeviceIdentity } from "../lib/device-identity";
import { REGISTRATION_EMAIL_DOMAIN_ERROR } from "../lib/email-risk";
import { extractNetworkSignals } from "../lib/network-risk";
import { getClientIp } from "../lib/rate-limit";
import { isNewRegistrationEmailBlocked } from "../lib/registration-email-policy";
import { err, ok } from "../lib/response";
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
    if (email && (await isNewRegistrationEmailBlocked(email))) {
      return err(c, 403, REGISTRATION_EMAIL_DOMAIN_ERROR, "EMAIL_DOMAIN_NOT_ALLOWED");
    }

    const remoteIp = getClientIp(c.req.raw.headers);
    const deviceIdentity = await ensureDeviceIdentity(c);
    const network = extractNetworkSignals(c.req.raw.headers);
    const turnstile = await verifyTurnstileToken({
      token: turnstileToken ?? "",
      remoteIp,
      expectedAction: "signup",
    });

    // Signup verification is advisory; generation verification remains mandatory.
    const event = await createPendingSignupRewardEvent({
      email,
      ip: remoteIp,
      deviceHash: deviceIdentity.deviceHash,
      network,
      turnstile,
    });

    setCookie(c, SIGNUP_REWARD_EVENT_COOKIE, event.id, getSignupRewardEventCookieOptions());

    return ok(c, {
      prepared: true,
      turnstileVerified: turnstile.enabled && turnstile.success,
    });
  },
);

export default signupRewardsRoute;
