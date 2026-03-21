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
      <div className="pointer-events-none absolute inset-0">
        <div className="absolute inset-x-0 top-0 h-56 bg-[radial-gradient(ellipse_at_top,rgba(255,255,255,0.08),transparent_62%)]" />
        <div className="absolute left-0 top-1/3 h-72 w-72 -translate-x-1/2 rounded-full bg-white/[0.03] blur-[120px]" />
      </div>

      <div className="relative flex h-screen gap-3 p-3 sm:p-4">
        <div className="hidden lg:block">
          <AppSidebar />
        </div>

        <div className="flex min-w-0 flex-1 flex-col overflow-hidden rounded-2xl border border-white/10 bg-card/55 backdrop-blur-2xl">
          <AppHeader />
          <main className="flex-1 overflow-auto">
            <Outlet />
          </main>
        </div>
      </div>
    </div>
  );
}
