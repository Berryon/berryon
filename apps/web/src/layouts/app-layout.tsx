import { matchPath, Navigate, useLocation } from "react-router";
import { LoadingScreen } from "@/components/loading-screen";
import { useSession } from "@/lib/auth-client";
import { ROUTES } from "@/lib/routes";
import { AppFrame } from "./app-frame";

export function AppLayout() {
  const { data: session, isPending, isRefetching } = useSession();
  const location = useLocation();

  // Show loading while checking auth
  if (isPending || (!session && isRefetching)) {
    return <LoadingScreen />;
  }

  if (!session) {
    return <Navigate to={ROUTES.LOGIN} state={{ from: location }} replace />;
  }

  return (
    <AppFrame
      key={session.user.id}
      fullBleed={matchPath(ROUTES.HOME, location.pathname) !== null}
    />
  );
}
