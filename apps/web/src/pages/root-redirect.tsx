import { Navigate } from "react-router";
import { ROUTES } from "@/lib/routes";

/** The open-source build has no marketing site: its root opens the app. */
export default function RootRedirect() {
  return <Navigate to={ROUTES.HOME} replace />;
}
