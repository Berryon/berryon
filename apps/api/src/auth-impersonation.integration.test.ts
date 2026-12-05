import { eq } from "drizzle-orm";
import { afterEach, describe, expect, it } from "vitest";
import { auth } from "./auth";
import { authAdminUserIds } from "./auth-admin-ids";
import { db } from "./db";
import { user } from "./db/schema";
import app from "./index";
import { createTestUser } from "./test/setup";

type CookieJar = Map<string, string>;

function updateCookieJar(jar: CookieJar, response: Response) {
  for (const setCookie of response.headers.getSetCookie()) {
    const [cookiePair] = setCookie.split(";", 1);
    if (!cookiePair) continue;

    const separatorIndex = cookiePair.indexOf("=");
    if (separatorIndex < 1) continue;

    const name = cookiePair.slice(0, separatorIndex);
    const value = cookiePair.slice(separatorIndex + 1);
    if (value) {
      jar.set(name, value);
    } else {
      jar.delete(name);
    }
  }
}

function serializeCookies(jar: CookieJar): string {
  return [...jar.entries()].map(([name, value]) => `${name}=${value}`).join("; ");
}

async function signInWithOtp(email: string): Promise<CookieJar> {
  const otp = await auth.api.createVerificationOTP({
    body: { email, type: "sign-in" },
  });
  const response = await auth.api.signInEmailOTP({
    body: { email, otp },
    asResponse: true,
  });
  const jar: CookieJar = new Map();
  updateCookieJar(jar, response);
  return jar;
}

async function readSession(jar: CookieJar) {
  return auth.api.getSession({
    headers: new Headers({ cookie: serializeCookies(jar) }),
  });
}

function readImpersonatedBy(session: Awaited<ReturnType<typeof readSession>>): string | null {
  return (
    (session?.session as { impersonatedBy?: string | null } | undefined)?.impersonatedBy ?? null
  );
}

afterEach(() => {
  process.env.ADMIN_EMAILS = undefined;
  authAdminUserIds.splice(0);
});

describe("admin impersonation lifecycle", () => {
  it("creates a 30-minute target session and restores the original admin session", async () => {
    const admin = await createTestUser({ email: "owner@example.com" });
    const target = await createTestUser({ email: "target@example.com" });
    process.env.ADMIN_EMAILS = admin.email;
    authAdminUserIds.splice(0, authAdminUserIds.length, admin.id);
    const jar = await signInWithOtp(admin.email);
    const startedAt = Date.now();

    const startResponse = await app.request("/api/auth/admin/impersonate-user", {
      method: "POST",
      headers: {
        cookie: serializeCookies(jar),
        "content-type": "application/json",
      },
      body: JSON.stringify({ userId: target.id }),
    });
    updateCookieJar(jar, startResponse);

    expect(startResponse.status).toBe(200);
    const impersonatedSession = await readSession(jar);
    expect(impersonatedSession?.user.id).toBe(target.id);
    expect(readImpersonatedBy(impersonatedSession)).toBe(admin.id);

    const expiresAt = impersonatedSession?.session.expiresAt.getTime();
    expect(expiresAt).toBeGreaterThanOrEqual(startedAt + 29 * 60 * 1000);
    expect(expiresAt).toBeLessThanOrEqual(startedAt + 31 * 60 * 1000);

    const stopResponse = await app.request("/api/auth/admin/stop-impersonating", {
      method: "POST",
      headers: { cookie: serializeCookies(jar) },
    });
    updateCookieJar(jar, stopResponse);

    expect(stopResponse.status).toBe(200);
    const restoredSession = await readSession(jar);
    expect(restoredSession?.user.id).toBe(admin.id);
    expect(readImpersonatedBy(restoredSession)).toBeNull();
  });

  it("revokes a banned user's sessions and allows sign-in again after unban", async () => {
    const admin = await createTestUser({ email: "owner@example.com" });
    const target = await createTestUser({ email: "abuser@example.com" });
    process.env.ADMIN_EMAILS = admin.email;
    authAdminUserIds.splice(0, authAdminUserIds.length, admin.id);
    const adminJar = await signInWithOtp(admin.email);
    const targetJar = await signInWithOtp(target.email);

    const banResponse = await app.request("/api/auth/admin/ban-user", {
      method: "POST",
      headers: {
        cookie: serializeCookies(adminJar),
        "content-type": "application/json",
      },
      body: JSON.stringify({ userId: target.id, banReason: "signup abuse" }),
    });

    expect(banResponse.status).toBe(200);
    expect(await readSession(targetJar)).toBeNull();
    const [bannedUser] = await db.select().from(user).where(eq(user.id, target.id));
    expect(bannedUser).toMatchObject({ banned: true, banReason: "signup abuse" });

    const bannedOtp = await auth.api.createVerificationOTP({
      body: { email: target.email, type: "sign-in" },
    });
    const bannedSignIn = await auth.api.signInEmailOTP({
      body: { email: target.email, otp: bannedOtp },
      asResponse: true,
    });
    expect(bannedSignIn.status).toBe(403);

    const unbanResponse = await app.request("/api/auth/admin/unban-user", {
      method: "POST",
      headers: {
        cookie: serializeCookies(adminJar),
        "content-type": "application/json",
      },
      body: JSON.stringify({ userId: target.id }),
    });

    expect(unbanResponse.status).toBe(200);
    const unbannedJar = await signInWithOtp(target.email);
    expect((await readSession(unbannedJar))?.user.id).toBe(target.id);
  });
});
