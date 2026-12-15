import { useEffect } from "react";
import { Navigate, Outlet, useLocation } from "react-router";
import { ImpersonationBanner } from "@/components/layout/impersonation-banner";
import { LoadingScreen } from "@/components/loading-screen";
import { useSession } from "@/lib/auth-client";
import { parseEditorTargetFromPath, prefetchCanvasRoute } from "@/lib/canvas-prefetch";
import { ROUTES } from "@/lib/routes";

/**
 * Canvas layout - full screen without sidebar
 * Used for the canvas editor page
 */
export function CanvasLayout() {
  const { data: session, isPending } = useSession();
  const location = useLocation();

  // Start downloading the lazy editor bundle, i18n namespaces, and project data immediately
  // in parallel with session verification so cold /canvas/:id entry collapses from 5 stages to 1.
  useEffect(() => {
    const target = parseEditorTargetFromPath(location.pathname);
    // The video route prefetches its own project after the workspace access check.
    if (target?.editorType === "canvas") {
      prefetchCanvasRoute(target.projectId, target.editorType);
    }
  }, [location.pathname]);

  // Show loading while checking auth
  if (isPending) {
    return <LoadingScreen />;
  }

  // Redirect to login if not authenticated
  if (!session) {
    return <Navigate to={ROUTES.LOGIN} state={{ from: location }} replace />;
  }

  return (
    <div className="relative h-screen w-screen overflow-hidden bg-background">
      <ImpersonationBanner />
      <div
        className="absolute inset-x-0 bottom-0 overflow-hidden"
        style={{ top: "var(--impersonation-height, 0px)" }}
      >
        <Outlet />
      </div>
    </div>
  );
}
