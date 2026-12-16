import { eq } from "drizzle-orm";
import { Hono } from "hono";
import { afterEach, describe, expect, it } from "vitest";
import { db } from "../db";
import { user } from "../db/schema";
import { invalidateSessionTokenCache, setCachedSession } from "../lib/session-cache";
import { createTestSession, createTestUser } from "../test/setup";
import { assetsRoute } from "./assets";
import profilesRoute from "./profiles";
import userRoute from "./user";

const app = new Hono()
  .route("/user", userRoute)
  .route("/profiles", profilesRoute)
  .route("/assets", assetsRoute);

afterEach(invalidateSessionTokenCache);

describe("account requests racing a shared cookie change", () => {
  for (const [path, method, body] of [
    ["/user/me", "PATCH", { name: "A's name" }],
    ["/profiles/update", "POST", { bio: "A's bio" }],
    ["/user/timezone", "POST", { timezone: "Asia/Shanghai" }],
    ["/user/balance/history?page=1&limit=15", "GET", undefined],
    ["/assets/list", "POST", {}],
    ["/assets/folders/list", "POST", {}],
    ["/assets/usage", "POST", undefined],
  ] as const) {
    it(`rejects a stale owner on ${method} ${path} without affecting the new account`, async () => {
      const account = await createTestUser({ name: "Second" });
      const session = await createTestSession(account.id);
      setCachedSession(session.token, account.id, { user: account, session });
      const request = (expected?: string) =>
        app.request(path, {
          method,
          headers: {
            cookie: `better-auth.session_token=${session.token}`,
            "content-type": "application/json",
            ...(expected === undefined ? {} : { "X-Expected-User-Id": expected }),
          },
          body: JSON.stringify(body),
        });
      const response = await request("first");
      expect(response.status).toBe(401);
      expect(await response.json()).toMatchObject({
        success: false,
        error: { code: "UNAUTHORIZED" },
      });
      const stored = await db.query.user.findFirst({ where: eq(user.id, account.id) });
      expect(stored).toMatchObject({ name: "Second", bio: null, timezone: "UTC" });
      expect((await request(account.id)).status).toBe(200);
      expect((await request()).status).toBe(200);
    });
  }
});
