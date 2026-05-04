import { useSession } from "@/lib/auth-client";
import { ROUTES } from "@/lib/routes";
import { useTranslation } from "react-i18next";
import { Navigate, useLocation } from "react-router-dom";
import { AppFrame } from "./app-frame";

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

  return <AppFrame />;
}
