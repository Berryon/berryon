import { zValidator } from "@hono/zod-validator";
import { prepareSignupRewardSchema } from "@repo/shared";
import { Hono } from "hono";
import { setCookie } from "hono/cookie";
import { getClientIp } from "../lib/rate-limit";
import { errors, ok } from "../lib/response";
import {
  SIGNUP_REWARD_EVENT_COOKIE,
  createPendingSignupRewardEvent,
  getSignupRewardEventCookieOptions,
} from "../lib/reward-event-service";
import { verifyTurnstileToken } from "../lib/turnstile-service";

const signupRewardsRoute = new Hono().post(
  "/prepare",
  zValidator("json", prepareSignupRewardSchema),
  async (c) => {
    const { email, turnstileToken } = c.req.valid("json");
    const remoteIp = getClientIp(c.req.raw.headers);
    const turnstile = await verifyTurnstileToken({
      token: turnstileToken ?? "",
      remoteIp,
      expectedAction: "signup",
    });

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
