import { Hono } from "hono";
import type { MiddlewareHandler } from "hono";
import { afterEach, describe, expect, it } from "vitest";

type BrowserSession = {
  user: { id: string; email: string };
  session: { id: string; impersonatedBy?: string | null };
};

type Dependencies = {
  getBrowserSession(headers: Headers): Promise<BrowserSession | null>;
  findUserById(userId: string): Promise<{ id: string; email: string } | null>;
  logLifecycle(data: Record<string, unknown>, message: string): void;
};

type GuardFactory = (dependencies?: Dependencies) => MiddlewareHandler;

const adminSession: BrowserSession = {
  user: { id: "admin-1", email: "owner@example.com" },
  session: { id: "admin-session" },
};

const target = { id: "target-1", email: "target@example.com" };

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
});

describe("createAuthAdminGuard", () => {
  it("hides every Better Auth admin route except impersonate and stop", async () => {
    const app = await createGuardedApp(createDependencies());

    const response = await app.request("/api/auth/admin/set-role", { method: "POST" });

    expect(response.status).toBe(404);
  });

  it("allows an impersonated target session to reach stop", async () => {
    const app = await createGuardedApp(
      createDependencies({
        getBrowserSession: async () => ({
          user: target,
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
    const secondAdmin = { id: "admin-2", email: "second-admin@example.com" };
    const app = await createGuardedApp(
      createDependencies({
        findUserById: async (userId) => {
          if (userId === adminSession.user.id) return adminSession.user;
          if (userId === secondAdmin.id) return secondAdmin;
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

    expect(selfResponse.status).toBe(403);
    expect(await selfResponse.json()).toMatchObject({ code: "IMPERSONATION_SELF_TARGET" });
    expect(adminResponse.status).toBe(403);
    expect(await adminResponse.json()).toMatchObject({ code: "IMPERSONATION_ADMIN_TARGET" });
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
