import { PublicFooter } from "@/components/layout/public-footer";
import { PublicHeader } from "@/components/layout/public-header";
import { ROUTES } from "@/lib/routes";
import { Outlet, useLocation } from "react-router-dom";

export function PublicLayout() {
  const location = useLocation();

  const isLandingPage = location.pathname === ROUTES.LANDING;

  return (
    <div className="relative min-h-screen overflow-hidden bg-background">
      <div className="pointer-events-none absolute inset-0">
        <div className="absolute inset-x-0 top-0 h-64 bg-[radial-gradient(ellipse_at_top,rgba(255,255,255,0.08),transparent_62%)]" />
        <div className="absolute right-0 top-24 h-80 w-80 translate-x-1/3 rounded-full bg-white/[0.04] blur-[120px]" />
      </div>
      <PublicHeader transparent={isLandingPage} />
      <main className={`relative ${isLandingPage ? "" : "pt-16"}`}>
        <Outlet />
      </main>
      <div className="relative">
        <PublicFooter />
      </div>
    </div>
  );
}
