export type ImpersonationState = {
  adminUserId: string;
  targetEmail: string;
};

export function getImpersonationState(value: unknown): ImpersonationState | null {
  if (!value || typeof value !== "object") return null;

  const candidate = value as {
    session?: { impersonatedBy?: unknown };
    user?: { email?: unknown };
  };
  const adminUserId = candidate.session?.impersonatedBy;
  const targetEmail = candidate.user?.email;

  if (typeof adminUserId !== "string" || !adminUserId) return null;
  if (typeof targetEmail !== "string" || !targetEmail) return null;

  return { adminUserId, targetEmail };
}
