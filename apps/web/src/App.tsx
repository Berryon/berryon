import { QueryClientProvider } from "@tanstack/react-query";
import { Suspense, lazy } from "react";
import { Navigate, Route, Routes, useLocation } from "react-router-dom";
import { Toaster } from "sonner";
import { CheckoutReturnHandler } from "./components/common/checkout-return-handler";
import { DialogsProvider } from "./components/common/dialogs";
import { RechargeDialog } from "./components/common/recharge-dialog";
import { UpdateNotifier } from "./components/common/update-notifier";
import { ErrorBoundary } from "./components/error-boundary";
import { LoadingScreen } from "./components/loading-screen";
import { SettingsProvider } from "./components/settings/settings-context";
import { useCanvasGestureGuard } from "./hooks/use-canvas-gesture-guard";
import { useCaptureInviteCode } from "./hooks/use-capture-invite-code";
import { queryClient } from "./lib/query-client";
import { ROUTES } from "./lib/routes";

// Layouts
import { AppLayout } from "./layouts/app-layout";
import { CanvasLayout } from "./layouts/canvas-layout";
import { ContentLayout } from "./layouts/content-layout";
import { PublicLayout } from "./layouts/public-layout";

// App Pages (protected)
import { AdminPage } from "./pages/admin";
import { ProjectsPage } from "./pages/dashboard/projects";
import { HomePage } from "./pages/home/index";

// Canvas Pages (lazy-loaded to keep tldraw out of initial bundle)
const CanvasPage = lazy(() =>
  import("./pages/canvas/index").then((m) => ({ default: m.CanvasPage })),
);
const LandingPage = lazy(() =>
  import("./pages/landing-page").then((m) => ({ default: m.LandingPage })),
);
const ChangelogPage = lazy(() =>
  import("./pages/changelog/index").then((m) => ({ default: m.ChangelogPage })),
);

// Public Pages
import { PrivacyPage, TermsPage } from "./pages/legal";
import { LoginPage } from "./pages/login";
import { NotFoundPage } from "./pages/not-found";
import { OAuthCallbackPage } from "./pages/oauth-callback";
import { PricingPage } from "./pages/pricing";

function LegacySettingsRedirect() {
  const location = useLocation();
  const params = new URLSearchParams(location.search);
  const isCheckoutSuccess =
    params.get("success") === "true" || params.get("recharge") === "success";

  return <Navigate to={`${ROUTES.HOME}${isCheckoutSuccess ? "?recharge=success" : ""}`} replace />;
}

function App() {
  useCanvasGestureGuard();
  useCaptureInviteCode();

  return (
    <ErrorBoundary>
      <QueryClientProvider client={queryClient}>
        <Toaster position="top-right" richColors closeButton />
        <CheckoutReturnHandler />
        <UpdateNotifier />
        <SettingsProvider>
          <DialogsProvider>
            <Routes>
              {/* Demo canvas landing — full screen, no layout chrome */}
              <Route
                path={ROUTES.LANDING}
                element={
                  <Suspense fallback={<LoadingScreen />}>
                    <LandingPage />
                  </Suspense>
                }
              />
              <Route path="/welcome" element={<Navigate to={ROUTES.LANDING} replace />} />

              {/* OAuth popup callback — standalone, no layout */}
              <Route path="/oauth-callback" element={<OAuthCallbackPage />} />

              {/* Public routes (marketing / auth) */}
              <Route element={<PublicLayout />}>
                <Route path={ROUTES.LOGIN} element={<LoginPage />} />
                <Route path="/register" element={<Navigate to={ROUTES.LOGIN} replace />} />
              </Route>

              {/* Low-frequency content pages */}
              <Route element={<ContentLayout />}>
                <Route path={ROUTES.PRICING} element={<PricingPage />} />
                <Route
                  path={ROUTES.CHANGELOG}
                  element={
                    <Suspense fallback={<LoadingScreen />}>
                      <ChangelogPage />
                    </Suspense>
                  }
                />
                <Route path={ROUTES.PRIVACY} element={<PrivacyPage />} />
                <Route path={ROUTES.TERMS} element={<TermsPage />} />
              </Route>

              {/* Protected routes - App */}
              <Route element={<AppLayout />}>
                <Route path={ROUTES.HOME} element={<HomePage />} />
                <Route path={ROUTES.PROJECTS} element={<ProjectsPage />} />
                <Route path={ROUTES.ADMIN} element={<AdminPage />} />
              </Route>
              <Route path="/settings" element={<LegacySettingsRedirect />} />

              {/* Protected routes - Canvas (full screen) */}
              <Route element={<CanvasLayout />}>
                <Route
                  path={ROUTES.CANVAS}
                  element={
                    <Suspense fallback={<LoadingScreen />}>
                      <CanvasPage />
                    </Suspense>
                  }
                />
              </Route>

              {/* 404 */}
              <Route path="*" element={<NotFoundPage />} />
            </Routes>
            <RechargeDialog />
          </DialogsProvider>
        </SettingsProvider>
      </QueryClientProvider>
    </ErrorBoundary>
  );
}

export default App;
