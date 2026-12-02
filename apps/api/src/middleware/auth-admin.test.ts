import type { MiddlewareHandler } from "hono";
import { Hono } from "hono";
import { afterEach, describe, expect, it } from "vitest";
import { authAdminUserIds } from "../auth-admin-ids";

type BrowserSession = {
  user: { id: string; email: string; emailVerified: boolean };
  session: { id: string; impersonatedBy?: string | null };
};

type Dependencies = {
  getBrowserSession(headers: Headers): Promise<BrowserSession | null>;
  findUserById(
    userId: string,
  ): Promise<{ id: string; email: string; emailVerified: boolean; role: string | null } | null>;
  logLifecycle(data: Record<string, unknown>, message: string): void;
};

type GuardFactory = (dependencies?: Dependencies) => MiddlewareHandler;

const adminSession: BrowserSession = {
  user: { id: "admin-1", emailVerified: true, email: "owner@example.com" },
  session: { id: "admin-session" },
};

const target = { id: "target-1", email: "target@example.com", emailVerified: true, role: null };
const initialAuthAdminUserIds = [...authAdminUserIds];

async function loadGuardFactory(): Promise<GuardFactory> {
  const modulePath = "./auth-admin";
  const guardModule = (await import(modulePath).catch(() => null)) as {
    createAuthAdminGuard?: GuardFactory;
  } | null;

  expect(guardModule?.createAuthAdminGuard).toBeTypeOf("function");

  return guardModule?.createAuthAdminGuard ?? (() => async (c) => c.json({ code: "MISSING" }, 500));
}

function createDependencies(overrides: Partial<Dependencies> = {}): Dependencies {
  return {
    getBrowserSession: async () => adminSession,
    findUserById: async (userId) => (userId === target.id ? target : null),
    logLifecycle: () => undefined,
    ...overrides,
  };
}

async function createGuardedApp(dependencies: Dependencies) {
  const createAuthAdminGuard = await loadGuardFactory();
  const app = new Hono();
  app.use("/api/auth/admin/*", createAuthAdminGuard(dependencies));
  app.all("/api/auth/admin/*", async (c) => {
    const body = c.req.method === "POST" ? await c.req.json().catch(() => null) : null;
    return c.json({ reached: true, body });
  });
  return app;
}

afterEach(() => {
  process.env.ADMIN_EMAILS = undefined;
  authAdminUserIds.splice(0, authAdminUserIds.length, ...initialAuthAdminUserIds);
});

describe("createAuthAdminGuard", () => {
  it("hides Better Auth admin routes outside the approved access actions", async () => {
    const app = await createGuardedApp(createDependencies());

    const response = await app.request("/api/auth/admin/set-role", { method: "POST" });

    expect(response.status).toBe(404);
  });

  it("allows configured admins to ban and unban non-admin users", async () => {
    process.env.ADMIN_EMAILS = adminSession.user.email;
    const app = await createGuardedApp(createDependencies());

    for (const path of ["/api/auth/admin/ban-user", "/api/auth/admin/unban-user"]) {
      const response = await app.request(path, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ userId: target.id, banReason: "abuse" }),
      });

      expect(response.status).toBe(200);
      expect(await response.json()).toMatchObject({
        reached: true,
        body: { userId: target.id },
      });
    }
  });

  it("allows an impersonated target session to reach stop", async () => {
    const app = await createGuardedApp(
      createDependencies({
        getBrowserSession: async () => ({
          user: { ...target, emailVerified: true },
          session: { id: "target-session", impersonatedBy: adminSession.user.id },
        }),
      }),
    );

    const response = await app.request("/api/auth/admin/stop-impersonating", { method: "POST" });

    expect(response.status).toBe(200);
    expect(await response.json()).toMatchObject({ reached: true });
  });

  it("requires a browser session whose email is currently configured as admin", async () => {
    process.env.ADMIN_EMAILS = "other@example.com";
    const app = await createGuardedApp(createDependencies());

    const response = await app.request("/api/auth/admin/impersonate-user", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ userId: target.id }),
    });

    expect(response.status).toBe(403);
  });

  it("requires a verified email for an allowlisted actor", async () => {
    process.env.ADMIN_EMAILS = adminSession.user.email;
    const app = await createGuardedApp(
      createDependencies({
        getBrowserSession: async () => ({
          ...adminSession,
          user: { ...adminSession.user, emailVerified: false },
        }),
      }),
    );
    const response = await app.request("/api/auth/admin/ban-user", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ userId: target.id }),
    });
    expect(response.status).toBe(403);
  });

  it("rejects impersonation without a real Better Auth browser session", async () => {
    process.env.ADMIN_EMAILS = adminSession.user.email;
    const app = await createGuardedApp(createDependencies({ getBrowserSession: async () => null }));

    const response = await app.request("/api/auth/admin/impersonate-user", {
      method: "POST",
      headers: {
        authorization: "Bearer automation-token",
        "content-type": "application/json",
      },
      body: JSON.stringify({ userId: target.id }),
    });

    expect(response.status).toBe(401);
  });

  it("rejects malformed impersonation bodies", async () => {
    process.env.ADMIN_EMAILS = adminSession.user.email;
    const app = await createGuardedApp(createDependencies());

    const response = await app.request("/api/auth/admin/impersonate-user", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: "not-json",
    });

    expect(response.status).toBe(400);
  });

  it("returns a stable error when the target is missing", async () => {
    process.env.ADMIN_EMAILS = adminSession.user.email;
    const app = await createGuardedApp(createDependencies());

    const response = await app.request("/api/auth/admin/impersonate-user", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ userId: "missing-user" }),
    });

    expect(response.status).toBe(404);
    expect(await response.json()).toMatchObject({ code: "IMPERSONATION_TARGET_NOT_FOUND" });
  });

  it("returns stable errors for self and configured-admin targets", async () => {
    process.env.ADMIN_EMAILS = `${adminSession.user.email},second-admin@example.com`;
    const secondAdmin = {
      id: "admin-2",
      email: "second-admin@example.com",
      emailVerified: true,
      role: null,
    };
    const unverifiedSquatter = {
      id: "squatter-1",
      email: "second-admin@example.com",
      emailVerified: false,
      role: null,
    };
    const app = await createGuardedApp(
      createDependencies({
        findUserById: async (userId) => {
          if (userId === adminSession.user.id) return { ...adminSession.user, role: null };
          if (userId === secondAdmin.id) return secondAdmin;
          if (userId === unverifiedSquatter.id) return unverifiedSquatter;
          return null;
        },
      }),
    );

    const requestTarget = (userId: string) =>
      app.request("/api/auth/admin/impersonate-user", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ userId }),
      });

    const selfResponse = await requestTarget(adminSession.user.id);
    const adminResponse = await requestTarget(secondAdmin.id);
    const banSquatterResponse = await app.request("/api/auth/admin/ban-user", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ userId: unverifiedSquatter.id }),
    });

    expect(selfResponse.status).toBe(403);
    expect(await selfResponse.json()).toMatchObject({ code: "IMPERSONATION_SELF_TARGET" });
    expect(adminResponse.status).toBe(403);
    expect(await adminResponse.json()).toMatchObject({ code: "IMPERSONATION_ADMIN_TARGET" });
    expect(banSquatterResponse.status).toBe(200);
  });

  it("preserves the request body for Better Auth downstream", async () => {
    process.env.ADMIN_EMAILS = adminSession.user.email;
    const app = await createGuardedApp(createDependencies());

    const response = await app.request("/api/auth/admin/impersonate-user", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ userId: target.id }),
    });

    expect(await response.json()).toMatchObject({ body: { userId: target.id } });
  });

  it.each([
    ["role", { id: target.id, email: target.email, emailVerified: true, role: "user, admin" }],
    ["configured id", { id: target.id, email: target.email, emailVerified: true, role: null }],
  ])(
    "protects %s admin targets from impersonation, ban, and unban",
    async (kind, protectedTarget) => {
      process.env.ADMIN_EMAILS = adminSession.user.email;
      if (kind === "configured id") authAdminUserIds.push(target.id);
      const app = await createGuardedApp(
        createDependencies({ findUserById: async () => protectedTarget }),
      );

      for (const path of [
        "/api/auth/admin/impersonate-user",
        "/api/auth/admin/ban-user",
        "/api/auth/admin/unban-user",
      ]) {
        const response = await app.request(path, {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({ userId: target.id }),
        });

        expect(response.status).toBe(403);
      }
    },
  );

  it("logs successful lifecycle events without request secrets", async () => {
    process.env.ADMIN_EMAILS = adminSession.user.email;
    const logs: Array<{ data: Record<string, unknown>; message: string }> = [];
    const app = await createGuardedApp(
      createDependencies({
        logLifecycle: (data, message) => logs.push({ data, message }),
      }),
    );

    await app.request("/api/auth/admin/impersonate-user", {
      method: "POST",
      headers: {
        cookie: "better-auth.session_token=secret-token",
        "content-type": "application/json",
        "user-agent": "guard-test",
        "x-forwarded-for": "203.0.113.10",
      },
      body: JSON.stringify({ userId: target.id }),
    });

    expect(logs).toHaveLength(1);
    expect(logs[0]?.data).toMatchObject({
      event: "admin_impersonation_started",
      actorUserId: adminSession.user.id,
      targetUserId: target.id,
      ip: "203.0.113.10",
      userAgent: "guard-test",
    });
    expect(JSON.stringify(logs)).not.toMatch(/cookie|secret-token|authorization/i);
  });

  it("logs successful ban lifecycle events", async () => {
    process.env.ADMIN_EMAILS = adminSession.user.email;
    const logs: Array<{ data: Record<string, unknown>; message: string }> = [];
    const app = await createGuardedApp(
      createDependencies({
        logLifecycle: (data, message) => logs.push({ data, message }),
      }),
    );

    await app.request("/api/auth/admin/ban-user", {
      method: "POST",
      headers: {
        "content-type": "application/json",
        "cf-connecting-ip": "203.0.113.20",
      },
      body: JSON.stringify({ userId: target.id, banReason: "signup abuse" }),
    });

    expect(logs).toHaveLength(1);
    expect(logs[0]?.data).toMatchObject({
      event: "admin_user_banned",
      actorUserId: adminSession.user.id,
      targetUserId: target.id,
      ip: "203.0.113.20",
      banReason: "signup abuse",
    });
    expect(logs[0]?.data).not.toHaveProperty("userId");
  });

  it("does not log when Better Auth rejects the downstream request", async () => {
    process.env.ADMIN_EMAILS = adminSession.user.email;
    const logs: Array<Record<string, unknown>> = [];
    const createAuthAdminGuard = await loadGuardFactory();
    const app = new Hono();
    app.use(
      "/api/auth/admin/*",
      createAuthAdminGuard(createDependencies({ logLifecycle: (data) => logs.push(data) })),
    );
    app.post("/api/auth/admin/impersonate-user", (c) => c.json({ code: "REJECTED" }, 403));

    await app.request("/api/auth/admin/impersonate-user", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ userId: target.id }),
    });

    expect(logs).toEqual([]);
  });
});
