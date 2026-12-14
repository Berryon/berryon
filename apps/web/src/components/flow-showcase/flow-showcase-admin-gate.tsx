import type { ReactNode } from "react";
import { Navigate } from "react-router";
import { getFlowShowcaseAccess } from "@/lib/flow-showcase";
import { ROUTES } from "@/lib/routes";

/**
 * Admin-only surface. Nothing renders while the profile loads, so a non-admin never sees the
 * page flash; non-admins are replaced to the app home so the URL is not left in their history.
 */
export function FlowShowcaseAdminGate({
  user,
  pending,
  fallback = null,
  children,
}: {
  user: { isAdmin?: boolean } | null | undefined;
  pending: boolean;
  /** Shown while the profile loads. */
  fallback?: ReactNode;
  children: ReactNode;
}) {
  const access = getFlowShowcaseAccess(user, pending);
  if (access === "denied") return <Navigate to={ROUTES.HOME} replace />;
  if (access === "loading") return <>{fallback}</>;
  return <>{children}</>;
}
