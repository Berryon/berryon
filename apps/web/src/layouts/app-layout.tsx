import { AnnouncementBar } from "@/components/layout/announcement-bar";
import { AppHeader } from "@/components/layout/app-header";
import { AppSidebar } from "@/components/layout/app-sidebar";
import { useSession } from "@/lib/auth-client";
import { ROUTES } from "@/lib/routes";
import { cn } from "@/lib/utils";
import { useAssetStore } from "@/stores/use-asset-store";
import { Suspense, lazy, useState } from "react";
import { useTranslation } from "react-i18next";
import { Navigate, Outlet, useLocation } from "react-router-dom";

const ManageAssetDialog = lazy(() =>
  import("@/components/assets/asset-dialog").then((m) => ({ default: m.AssetDialog })),
);

export function AppLayout() {
  const { data: session, isPending } = useSession();
  const location = useLocation();
  const { t } = useTranslation("common");
  const [isSidebarExpanded, setIsSidebarExpanded] = useState(true);
  const isManageAssetDialogOpen = useAssetStore((state) => state.open && state.mode === "manage");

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
          className={cn(
            "hidden transition-[width] duration-200 lg:fixed lg:left-0 lg:block",
            isSidebarExpanded ? "lg:w-[272px]" : "lg:w-[80px]",
          )}
          style={{
            top: "var(--announcement-height, 0px)",
            bottom: 0,
          }}
        >
          <AppSidebar expanded={isSidebarExpanded} onExpandedChange={setIsSidebarExpanded} />
        </div>

        <div
          className={cn(
            "flex min-w-0 flex-1 flex-col overflow-hidden px-3 pb-3 pt-3 transition-[margin-left] duration-200 sm:px-4 lg:px-6 lg:pb-6 lg:pt-4",
            isSidebarExpanded ? "lg:ml-[272px]" : "lg:ml-[80px]",
          )}
        >
          <AppHeader />
          <main className="flex-1 overflow-auto pt-3 lg:pt-0">
            <Outlet />
          </main>
        </div>
      </div>
      {isManageAssetDialogOpen ? (
        <Suspense fallback={null}>
          <ManageAssetDialog mode="manage" />
        </Suspense>
      ) : null}
    </div>
  );
}
