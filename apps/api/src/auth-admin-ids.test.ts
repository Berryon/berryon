import { afterEach, describe, expect, it, vi } from "vitest";
import { appLogger } from "./lib/logger";
import { createTestUser } from "./test/setup";

async function loadResolver() {
  return import("./auth-admin-ids").catch(() => null);
}

afterEach(async () => {
  process.env.ADMIN_EMAILS = undefined;
  vi.restoreAllMocks();
  const resolver = await loadResolver();
  resolver?.authAdminUserIds.splice(0);
});

describe("initializeAuthAdminUserIds", () => {
  it("resolves normalized configured emails to existing user ids", async () => {
    const admin = await createTestUser({ emailVerified: true, email: "owner@example.com" });
    await createTestUser({ email: "unverified@example.com", emailVerified: false });
    process.env.ADMIN_EMAILS = " OWNER@example.com, unverified@example.com, missing@example.com ";
    const resolver = await loadResolver();

    expect(resolver).not.toBeNull();
    if (!resolver) return;

    await resolver.initializeAuthAdminUserIds();

    expect(resolver.authAdminUserIds).toEqual([admin.id]);
  });

  it("clears the shared list when ADMIN_EMAILS is empty", async () => {
    const resolver = await loadResolver();

    expect(resolver).not.toBeNull();
    if (!resolver) return;
    resolver.authAdminUserIds.push("stale-admin-id");

    await resolver.initializeAuthAdminUserIds();

    expect(resolver.authAdminUserIds).toEqual([]);
  });

  it("checks membership against the resolved admin ids", async () => {
    const resolver = await loadResolver();

    expect(resolver).not.toBeNull();
    if (!resolver) return;
    resolver.authAdminUserIds.push("admin-user");

    expect(resolver.isAuthAdminUserId("admin-user")).toBe(true);
    expect(resolver.isAuthAdminUserId("regular-user")).toBe(false);
  });

  it("replaces ids across repeated initialization", async () => {
    const first = await createTestUser({ emailVerified: true, email: "first@example.com" });
    const second = await createTestUser({ emailVerified: true, email: "second@example.com" });
    const resolver = await loadResolver();

    expect(resolver).not.toBeNull();
    if (!resolver) return;

    process.env.ADMIN_EMAILS = first.email;
    await resolver.initializeAuthAdminUserIds();
    process.env.ADMIN_EMAILS = second.email;
    await resolver.initializeAuthAdminUserIds();

    expect(resolver.authAdminUserIds).toEqual([second.id]);
  });

  it("warns with a count when configured emails have no user account", async () => {
    process.env.ADMIN_EMAILS = "missing@example.com";
    const warn = vi.spyOn(appLogger, "warn");
    const resolver = await loadResolver();

    expect(resolver).not.toBeNull();
    if (!resolver) return;

    await resolver.initializeAuthAdminUserIds();

    expect(warn).toHaveBeenCalledWith({ missingCount: 1 }, "configured auth admins not found");
  });
});
