const ERROR_KEYS: Record<string, string> = {
  IMPERSONATION_TARGET_NOT_FOUND: "admin:users.impersonation.targetNotFound",
  IMPERSONATION_SELF_TARGET: "admin:users.impersonation.selfTarget",
  IMPERSONATION_ADMIN_TARGET: "admin:users.impersonation.adminTarget",
};

export function getImpersonationErrorKey(code?: string): string {
  return (code && ERROR_KEYS[code]) || "admin:users.impersonation.failed";
}
