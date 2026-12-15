import { type ReactNode, useEffect } from "react";
import { Navigate, useParams } from "react-router";
import { useUserMe } from "@/hooks/use-user-me";
import { prefetchCanvasRoute } from "@/lib/canvas-prefetch";
import { ROUTES } from "@/lib/routes";
import { canUseVideoWorkspace, getVideoWorkspaceAccess } from "@/lib/video-workspace";

/**
 * Gate for every Video route (`canUseVideoWorkspace`). Nothing renders while the profile loads, so
 * a user without access never sees the page flash; they are replaced to the app home so the URL is
 * not left in their history.
 */
export function VideoWorkspaceGate({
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
  const access = getVideoWorkspaceAccess(user, pending);
  if (access === "denied") return <Navigate to={ROUTES.HOME} replace />;
  if (access === "loading") return <>{fallback}</>;
  return <>{children}</>;
}

/** `VideoWorkspaceGate` fed by the signed-in profile, for route elements. */
export function VideoWorkspaceRoute({
  fallback,
  children,
}: {
  fallback?: ReactNode;
  children: ReactNode;
}) {
  const { data: user, isPending } = useUserMe();
  const { id } = useParams();
  const allowed = canUseVideoWorkspace(user);
  useEffect(() => {
    if (allowed && id) prefetchCanvasRoute(id, "flow");
  }, [allowed, id]);
  return (
    <VideoWorkspaceGate user={user} pending={isPending} fallback={fallback}>
      {children}
    </VideoWorkspaceGate>
  );
}
