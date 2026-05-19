import { QueryClientProvider } from "@tanstack/react-query";
import { Suspense, lazy } from "react";
import { type Location, Navigate, Route, Routes, useLocation } from "react-router-dom";
import { Toaster } from "sonner";
import { GoogleOneTapPrompt } from "./components/auth/google-one-tap-prompt";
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

// Canvas Pages (lazy-loaded to keep tldraw out of initial bundle)
const HomePage = lazy(() => import("./pages/home/index").then((m) => ({ default: m.HomePage })));
const ProjectsPage = lazy(() =>
  import("./pages/dashboard/projects").then((m) => ({ default: m.ProjectsPage })),
);
const AdminPage = lazy(() => import("./pages/admin").then((m) => ({ default: m.AdminPage })));
const CanvasPage = lazy(() =>
  import("./pages/canvas/index").then((m) => ({ default: m.CanvasPage })),
);
const BrandSetupPage = lazy(() =>
  import("./pages/brand-setup/index").then((m) => ({ default: m.BrandSetupPage })),
);
const LandingPage = lazy(() =>
  import("./pages/landing-page").then((m) => ({ default: m.LandingPage })),
);
const ChangelogPage = lazy(() =>
  import("./pages/changelog/index").then((m) => ({ default: m.ChangelogPage })),
);
const PricingPage = lazy(() => import("./pages/pricing").then((m) => ({ default: m.PricingPage })));
const ImageToolsPage = lazy(() =>
  import("./pages/image-tools").then((m) => ({ default: m.ImageToolsPage })),
);
const ExploreDetailRoute = lazy(() =>
  import("./pages/explore/explore-detail-route").then((m) => ({ default: m.ExploreDetailRoute })),
);
const ProfileRoute = lazy(() =>
  import("./pages/profile/profile-route").then((m) => ({ default: m.ProfileRoute })),
);
const PrivacyPage = lazy(async () => {
  const m = await import("./pages/legal");
  return { default: m.PrivacyPage };
});
const TermsPage = lazy(async () => {
  const m = await import("./pages/legal");
  return { default: m.TermsPage };
});

import { LoginPage } from "./pages/login";
import { NotFoundPage } from "./pages/not-found";
import { OAuthCallbackPage } from "./pages/oauth-callback";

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
  const location = useLocation();
  const locationState = location.state as { backgroundLocation?: Location } | null;
  const backgroundLocation = locationState?.backgroundLocation;

  return (
    <ErrorBoundary>
      <QueryClientProvider client={queryClient}>
        <Toaster position="top-right" richColors closeButton />
        <GoogleOneTapPrompt />
        <CheckoutReturnHandler />
        <UpdateNotifier />
        <SettingsProvider>
          <DialogsProvider>
            <Routes location={backgroundLocation ?? location}>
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
                <Route
                  path={ROUTES.IMAGE_TOOLS}
                  element={
                    <Suspense fallback={<LoadingScreen />}>
                      <ImageToolsPage />
                    </Suspense>
                  }
                />
                <Route path={ROUTES.LOGIN} element={<LoginPage />} />
                <Route path="/register" element={<Navigate to={ROUTES.LOGIN} replace />} />
              </Route>

              {/* Low-frequency content pages */}
              <Route element={<ContentLayout />}>
                <Route
                  path={ROUTES.PRICING}
                  element={
                    <Suspense fallback={<LoadingScreen />}>
                      <PricingPage />
                    </Suspense>
                  }
                />
                <Route
                  path={ROUTES.CHANGELOG}
                  element={
                    <Suspense fallback={<LoadingScreen />}>
                      <ChangelogPage />
                    </Suspense>
                  }
                />
                <Route
                  path={ROUTES.PRIVACY}
                  element={
                    <Suspense fallback={<LoadingScreen />}>
                      <PrivacyPage />
                    </Suspense>
                  }
                />
                <Route
                  path={ROUTES.TERMS}
                  element={
                    <Suspense fallback={<LoadingScreen />}>
                      <TermsPage />
                    </Suspense>
                  }
                />
                <Route
                  path={ROUTES.PROFILE}
                  element={
                    <Suspense fallback={<LoadingScreen />}>
                      <ProfileRoute />
                    </Suspense>
                  }
                />
              </Route>

              {/* Public/session-aware home */}
              <Route
                path={ROUTES.HOME}
                element={
                  <Suspense fallback={<LoadingScreen />}>
                    <HomePage />
                  </Suspense>
                }
              />
              <Route
                path={ROUTES.EXPLORE_DETAIL}
                element={
                  <Suspense fallback={<LoadingScreen />}>
                    <ExploreDetailRoute presentation="page" />
                  </Suspense>
                }
              />

              {/* Protected routes - App */}
              <Route element={<AppLayout />}>
                <Route
                  path={ROUTES.PROJECTS}
                  element={
                    <Suspense fallback={<LoadingScreen />}>
                      <ProjectsPage />
                    </Suspense>
                  }
                />
                <Route
                  path={ROUTES.ADMIN}
                  element={
                    <Suspense fallback={<LoadingScreen />}>
                      <AdminPage />
                    </Suspense>
                  }
                />
              </Route>
              <Route path="/settings" element={<LegacySettingsRedirect />} />

              {/* Protected routes - Canvas (full screen) */}
              <Route element={<CanvasLayout />}>
                <Route
                  path={ROUTES.BRAND_SETUP}
                  element={
                    <Suspense fallback={<LoadingScreen />}>
                      <BrandSetupPage />
                    </Suspense>
                  }
                />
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
            {backgroundLocation ? (
              <Routes>
                <Route
                  path={ROUTES.EXPLORE_DETAIL}
                  element={
                    <Suspense fallback={null}>
                      <ExploreDetailRoute presentation="modal" />
                    </Suspense>
                  }
                />
              </Routes>
            ) : null}
            <RechargeDialog />
          </DialogsProvider>
        </SettingsProvider>
      </QueryClientProvider>
    </ErrorBoundary>
  );
}

export default App;
