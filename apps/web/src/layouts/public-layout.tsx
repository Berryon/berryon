import { Outlet, useLocation } from "react-router";
import { PublicFooter } from "@/components/layout/public-footer";
import { PublicHeader } from "@/components/layout/public-header";
import { ROUTES } from "@/lib/routes";

export function PublicLayout() {
  const { pathname } = useLocation();
  const hideFooter = pathname === ROUTES.LOGIN || pathname === "/register";

  return (
    <div className="relative min-h-screen bg-background">
      <div className="pointer-events-none absolute inset-0 overflow-hidden">
        <div className="absolute inset-x-0 top-0 h-64 bg-[radial-gradient(ellipse_at_top,rgba(255,255,255,0.08),transparent_62%)]" />
        <div className="absolute right-0 top-24 h-80 w-80 translate-x-1/3 rounded-full bg-white/4 blur-[120px]" />
      </div>
      <PublicHeader />
      <main id="main-content" tabIndex={-1} className="marketing-accent-glow relative">
        <Outlet />
      </main>
      {!hideFooter && (
        <div className="relative">
          <PublicFooter />
        </div>
      )}
    </div>
  );
}
