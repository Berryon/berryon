import { Navigate, useLocation } from "react-router";
import { LoadingScreen } from "@/components/loading-screen";
import { useSession } from "@/lib/auth-client";
import { ROUTES } from "@/lib/routes";
import { AppFrame } from "./app-frame";

export function AppLayout() {
  const { data: session, isPending } = useSession();
  const location = useLocation();

  // Show loading while checking auth
  if (isPending) {
    return <LoadingScreen />;
  }

  // Redirect to login if not authenticated
  if (!session) {
    return <Navigate to={ROUTES.LOGIN} state={{ from: location }} replace />;
  }

  return <AppFrame key={session.user.id} />;
}
