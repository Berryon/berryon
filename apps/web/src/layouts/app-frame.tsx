import { AnnouncementBar } from "@/components/layout/announcement-bar";
import { AppHeader } from "@/components/layout/app-header";
import { AppSidebar } from "@/components/layout/app-sidebar";
import { cn } from "@/lib/utils";
import { useAssetStore } from "@/stores/use-asset-store";
import { Suspense, lazy, type ReactNode, useState } from "react";
import { Outlet } from "react-router-dom";

interface AppFrameProps {
  children?: ReactNode;
}

const ManageAssetDialog = lazy(() =>
  import("@/components/assets/asset-dialog").then((m) => ({ default: m.AssetDialog })),
);

export function AppFrame({ children }: AppFrameProps) {
  const [isSidebarExpanded, setIsSidebarExpanded] = useState(true);
  const isManageAssetDialogOpen = useAssetStore((state) => state.open && state.mode === "manage");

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
          <main className="flex-1 overflow-auto pt-3 lg:pt-0">{children ?? <Outlet />}</main>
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
