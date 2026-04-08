import { QueryClientProvider } from "@tanstack/react-query";
import { Suspense, lazy } from "react";
import { Navigate, Route, Routes } from "react-router-dom";
import { Toaster } from "sonner";
import { RechargeDialog } from "./components/common/recharge-dialog";
import { ErrorBoundary } from "./components/error-boundary";
import { LoadingScreen } from "./components/loading-screen";
import { ModalBridgeProvider } from "./components/modal-bridge/modal-bridge-context";
import { PricingProvider } from "./components/pricing/pricing-context";
import { SettingsProvider } from "./components/settings/settings-context";
import { useCanvasGestureGuard } from "./hooks/use-canvas-gesture-guard";
import { queryClient } from "./lib/query-client";
import { ROUTES } from "./lib/routes";

// Layouts
import { AppLayout } from "./layouts/app-layout";
import { CanvasLayout } from "./layouts/canvas-layout";
import { PublicLayout } from "./layouts/public-layout";

// App Pages (protected)
import { AdminPage } from "./pages/admin";
import { ProjectsPage } from "./pages/dashboard/projects";
import { HomePage } from "./pages/home/index";

// Canvas Pages (lazy-loaded to keep tldraw out of initial bundle)
const CanvasPage = lazy(() =>
  import("./pages/canvas/index").then((m) => ({ default: m.CanvasPage })),
);
const DemoCanvas = lazy(() =>
  import("./pages/demo-canvas").then((m) => ({ default: m.DemoCanvas })),
);

// Public Pages
import { LoginPage } from "./pages/login";
import { NotFoundPage } from "./pages/not-found";
import { OAuthCallbackPage } from "./pages/oauth-callback";
import { PricingPage } from "./pages/pricing";

function App() {
  useCanvasGestureGuard();

  return (
    <ErrorBoundary>
      <QueryClientProvider client={queryClient}>
        <ModalBridgeProvider>
          <PricingProvider>
            <SettingsProvider>
              <Routes>
                {/* Demo canvas landing — full screen, no layout chrome */}
                <Route
                  path={ROUTES.LANDING}
                  element={
                    <Suspense fallback={<LoadingScreen />}>
                      <DemoCanvas />
                    </Suspense>
                  }
                />
                <Route path="/welcome" element={<Navigate to={ROUTES.LANDING} replace />} />

                {/* OAuth popup callback — standalone, no layout */}
                <Route path="/oauth-callback" element={<OAuthCallbackPage />} />

                {/* Public routes (marketing / auth) */}
                <Route element={<PublicLayout />}>
                  <Route path={ROUTES.PRICING} element={<PricingPage />} />
                  <Route path={ROUTES.LOGIN} element={<LoginPage />} />
                  <Route path="/register" element={<Navigate to={ROUTES.LOGIN} replace />} />
                </Route>

                {/* Protected routes - App */}
                <Route element={<AppLayout />}>
                  <Route path={ROUTES.HOME} element={<HomePage />} />
                  <Route path={ROUTES.PROJECTS} element={<ProjectsPage />} />
                  <Route path={ROUTES.ADMIN} element={<AdminPage />} />
                </Route>
                <Route path="/settings" element={<Navigate to={ROUTES.HOME} replace />} />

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
              <Toaster position="top-right" richColors closeButton />
              <RechargeDialog />
            </SettingsProvider>
          </PricingProvider>
        </ModalBridgeProvider>
      </QueryClientProvider>
    </ErrorBoundary>
  );
}

export default App;
