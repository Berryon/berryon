import { zValidator } from "@hono/zod-validator";
import { captureSignupAttributionSchema } from "@repo/shared";
import { Hono } from "hono";
import { setSignedCookie } from "hono/cookie";
import { env } from "../env";
import { errors, ok } from "../lib/response";
import {
  getSignupAttributionCookieOptions,
  readSignupAttributionCookie,
  SIGNUP_ATTRIBUTION_COOKIE,
} from "../lib/signup-attribution";

const registrationAttributionRoute = new Hono().post(
  "/capture",
  zValidator("json", captureSignupAttributionSchema, (result, c) => {
    if (!result.success) return errors.badRequest(c, "Invalid registration attribution");
  }),
  async (c) => {
    const existing = await readSignupAttributionCookie(c.req.raw.headers, env.BETTER_AUTH_SECRET);
    if (!existing) {
      await setSignedCookie(
        c,
        SIGNUP_ATTRIBUTION_COOKIE,
        JSON.stringify({
          firstTouch: c.req.valid("json").firstTouch,
          capturedAt: new Date().toISOString(),
        }),
        env.BETTER_AUTH_SECRET,
        getSignupAttributionCookieOptions(),
      );
    }
    return ok(c, { captured: true });
  },
);

export default registrationAttributionRoute;
