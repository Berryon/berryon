import { ImpersonationBanner } from "@/components/layout/impersonation-banner";
import { useSession } from "@/lib/auth-client";
import { ROUTES } from "@/lib/routes";
import { useTranslation } from "react-i18next";
import { Navigate, Outlet, useLocation } from "react-router-dom";

/**
 * Canvas layout - full screen without sidebar
 * Used for the canvas editor page
 */
export function CanvasLayout() {
  const { data: session, isPending } = useSession();
  const location = useLocation();
  const { t } = useTranslation("common");

  // Show loading while checking auth
  if (isPending) {
    return (
      <div className="flex h-screen items-center justify-center bg-background">
        <div className="text-muted-foreground">{t("status.loading")}</div>
      </div>
    );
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
