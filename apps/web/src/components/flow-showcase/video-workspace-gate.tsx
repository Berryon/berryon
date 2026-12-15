import { type ReactNode, useEffect, useState } from "react";
import { Navigate, useParams } from "react-router";
import { useUserMe } from "@/hooks/use-user-me";
import { prefetchCanvasRoute } from "@/lib/canvas-prefetch";
import { ROUTES } from "@/lib/routes";
import { getVideoWorkspaceAccess } from "@/lib/video-workspace";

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

/** Apply the same access decision to the two full-screen editor routes. */
export function VideoWorkspaceRoute({
  fallback,
  children,
}: {
  fallback?: ReactNode;
  children: ReactNode;
}) {
  const { data: user, isPending } = useUserMe();
  const { id } = useParams();
  const access = getVideoWorkspaceAccess(user, isPending);
  // Better Auth rechecks on tab focus too. Hide an already admitted editor during that check
  // without dropping unsaved edits or running /new's create-on-mount a second time.
  const [admitted, setAdmitted] = useState<string | null>(null);
  useEffect(() => {
    if (access !== "allowed") return;
    setAdmitted(id ?? "new");
    if (id) prefetchCanvasRoute(id, "flow", user?.id);
  }, [access, id, user?.id]);
  if (access === "denied") return <Navigate to={ROUTES.HOME} replace />;
  const checking = access === "loading";
  return (
    <>
      {checking && fallback}
      {(!checking || admitted === (id ?? "new")) && (
        <div className="h-full" hidden={checking} inert={checking}>
          {children}
        </div>
      )}
    </>
  );
}
