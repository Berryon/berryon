import { AssetDialog } from "@/components/assets/asset-dialog";
import { AnnouncementBar } from "@/components/layout/announcement-bar";
import { AppHeader } from "@/components/layout/app-header";
import { AppSidebar } from "@/components/layout/app-sidebar";
import { useSession } from "@/lib/auth-client";
import { ROUTES } from "@/lib/routes";
import { useTranslation } from "react-i18next";
import { Navigate, Outlet, useLocation } from "react-router-dom";

export function AppLayout() {
  const { data: session, isPending } = useSession();
  const location = useLocation();
  const { t } = useTranslation("common");

  // Show loading while checking auth
  if (isPending) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-background">
        <div className="text-muted-foreground">{t("status.loading")}</div>
      </div>
    );
  }

  // Redirect to login if not authenticated
  if (!session) {
    return <Navigate to={ROUTES.LOGIN} state={{ from: location }} replace />;
  }

  return (
    <div className="relative min-h-screen overflow-hidden bg-background">
      <AnnouncementBar />
      <div
        className="relative flex min-h-screen"
        style={{ paddingTop: "var(--announcement-height, 0px)" }}
      >
        <div
          className="hidden lg:fixed lg:left-0 lg:block lg:w-[272px]"
          style={{
            top: "var(--announcement-height, 0px)",
            bottom: 0,
          }}
        >
          <AppSidebar />
        </div>

        <div className="flex min-w-0 flex-1 flex-col overflow-hidden px-3 pb-3 pt-3 sm:px-4 lg:ml-[272px] lg:px-6 lg:pb-6 lg:pt-4">
          <AppHeader />
          <main className="flex-1 overflow-auto pt-3 lg:pt-0">
            <Outlet />
          </main>
        </div>
      </div>
      <AssetDialog mode="manage" />
    </div>
  );
}
