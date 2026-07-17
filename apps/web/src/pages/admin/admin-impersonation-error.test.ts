import assert from "node:assert/strict";
import test from "node:test";
import { authClient } from "@/lib/auth-client";

const errorModulePath = "./admin-impersonation-error";

async function loadErrorMapper() {
  return import(errorModulePath).catch(() => null) as Promise<{
    getImpersonationErrorKey?: (code?: string) => string;
  } | null>;
}

test("Better Fetch exposes compatible auth errors at result.error.code", async () => {
  const result = await authClient.$fetch("/admin/impersonate-user", {
    method: "POST",
    body: { userId: "target-1" },
    customFetchImpl: async () =>
      new Response(
        JSON.stringify({
          code: "IMPERSONATION_SELF_TARGET",
          message: "You cannot impersonate yourself",
        }),
        { status: 403, headers: { "content-type": "application/json" } },
      ),
  });

  assert.equal((result.error as { code?: string } | null)?.code, "IMPERSONATION_SELF_TARGET");
});

test("impersonation error codes map to specific localized messages", async () => {
  const mapperModule = await loadErrorMapper();
  assert.equal(typeof mapperModule?.getImpersonationErrorKey, "function");
  const mapError = mapperModule?.getImpersonationErrorKey;
  if (!mapError) return;

  assert.equal(
    mapError("IMPERSONATION_TARGET_NOT_FOUND"),
    "admin:users.impersonation.targetNotFound",
  );
  assert.equal(mapError("IMPERSONATION_SELF_TARGET"), "admin:users.impersonation.selfTarget");
  assert.equal(mapError("IMPERSONATION_ADMIN_TARGET"), "admin:users.impersonation.adminTarget");
  assert.equal(mapError("UNEXPECTED"), "admin:users.impersonation.failed");
  assert.equal(mapError(), "admin:users.impersonation.failed");
});
