import { QueryClientProvider } from "@tanstack/react-query";
import { lazy, Suspense, useEffect } from "react";
import { type Location, Navigate, Route, Routes, useLocation } from "react-router";
import { CheckoutReturnHandler } from "./components/common/checkout-return-handler";
import { DialogsProvider } from "./components/common/dialogs";
import { UpdateNotifier } from "./components/common/update-notifier";
import { ErrorBoundary } from "./components/error-boundary";
import { AppEntryDialogs } from "./components/layout/app-entry-dialogs";
import { LoadingScreen } from "./components/loading-screen";
import { ExternalReplaceRedirect } from "./components/routing/external-replace-redirect";
import { SettingsProvider } from "./components/settings/settings-context";
import { useCanvasGestureGuard } from "./hooks/use-canvas-gesture-guard";
import { useCaptureInviteCode } from "./hooks/use-capture-invite-code";
// Layouts
import { AppLayout } from "./layouts/app-layout";
import { CanvasLayout } from "./layouts/canvas-layout";
import { ContentLayout } from "./layouts/content-layout";
import { PublicLayout } from "./layouts/public-layout";
import { getFeatureGuideUrl } from "./lib/feature-guide";
import { queryClient } from "./lib/query-client";
import { ROUTES } from "./lib/routes";
import { useRechargeStore } from "./stores/use-recharge-store";
import { useSubscriptionStore } from "./stores/use-subscription-store";

const ReviewPage = lazy(() =>
  import("./pages/review/index").then((m) => ({ default: m.ReviewPage })),
);
const ReviewInvitePage = lazy(() =>
  import("./pages/review/invite").then((m) => ({ default: m.InvitePage })),
);

// Canvas Pages (lazy-loaded to keep tldraw out of initial bundle)
const HomePage = lazy(() => import("./pages/home/index").then((m) => ({ default: m.HomePage })));
const ProjectsPage = lazy(() =>
  import("./pages/dashboard/projects").then((m) => ({ default: m.ProjectsPage })),
);
const BrandKitsPage = lazy(() =>
  import("./pages/brand-kits/index").then((m) => ({ default: m.BrandKitsPage })),
);
const BrandKitEditorPage = lazy(() =>
  import("./pages/brand-kits/editor").then((m) => ({ default: m.BrandKitEditorPage })),
);
const AssetsPage = lazy(() =>
  import("./pages/assets/index").then((m) => ({ default: m.AssetsPage })),
);
const MoodboardsPage = lazy(() =>
  import("./pages/moodboards/index").then((m) => ({ default: m.MoodboardsPage })),
);
const MoodboardDetailPage = lazy(() =>
  import("./pages/moodboards/detail").then((m) => ({ default: m.MoodboardDetailPage })),
);
const AdminPage = lazy(() => import("./pages/admin").then((m) => ({ default: m.AdminPage })));
const CanvasPage = lazy(() =>
  import("./pages/canvas/index").then((m) => ({ default: m.CanvasPage })),
);
const CanvasNewPage = lazy(() =>
  import("./pages/canvas/new").then((m) => ({ default: m.CanvasNewPage })),
);
const BrandSetupPage = lazy(() =>
  import("./pages/brand-setup/index").then((m) => ({ default: m.BrandSetupPage })),
);
const ExplorePage = lazy(() =>
  import("./pages/explore/index").then((m) => ({ default: m.ExplorePage })),
);
const ExploreDetailRoute = lazy(() =>
  import("./pages/explore/explore-detail-route").then((m) => ({ default: m.ExploreDetailRoute })),
);
const ProfileRoute = lazy(() =>
  import("./pages/profile/profile-route").then((m) => ({ default: m.ProfileRoute })),
);
const RechargeDialog = lazy(() =>
  import("./components/common/recharge-dialog").then((m) => ({ default: m.RechargeDialog })),
);
const SubscriptionDialog = lazy(() =>
  import("./components/common/subscription-dialog").then((m) => ({
    default: m.SubscriptionDialog,
  })),
);

import { LoginPage } from "./pages/login";
import { NotFoundPage } from "./pages/not-found";
import { OAuthCallbackPage } from "./pages/oauth-callback";

const MARKETING_HOME_URL = "https://berryon.art/";
const MARKETING_CHANGELOG_URL = "https://berryon.art/changelog";
const MARKETING_IMAGE_TOOLS_URL = "https://berryon.art/image-tools";
const MARKETING_PRIVACY_URL = "https://berryon.art/privacy";
const MARKETING_TERMS_URL = "https://berryon.art/terms";
const areDevLabsEnabled = import.meta.env.DEV || import.meta.env.MODE === "test";
const AgentPanelLabPage = areDevLabsEnabled
  ? lazy(() =>
      import("./pages/dev/agent-panel-lab").then((m) => ({ default: m.AgentPanelLabPage })),
    )
  : null;
const DecomposeLabPage = areDevLabsEnabled
  ? lazy(() => import("./pages/dev/decompose-lab").then((m) => ({ default: m.DecomposeLabPage })))
  : null;
const LayerAgentLabPage = areDevLabsEnabled
  ? lazy(() =>
      import("./pages/dev/layer-agent-lab").then((m) => ({ default: m.LayerAgentLabPage })),
    )
  : null;
const EditTextLabPage = areDevLabsEnabled
  ? lazy(() => import("./pages/dev/edit-text-lab").then((m) => ({ default: m.EditTextLabPage })))
  : null;

function ExternalRedirect({ to }: { to: string }) {
  useEffect(() => {
    window.location.replace(to);
  }, [to]);

  return <LoadingScreen />;
}

function LegacySettingsRedirect() {
  const location = useLocation();
  const params = new URLSearchParams(location.search);
  const isCheckoutSuccess =
    params.get("success") === "true" || params.get("recharge") === "success";

  return <Navigate to={`${ROUTES.HOME}${isCheckoutSuccess ? "?recharge=success" : ""}`} replace />;
}

function GlobalPaymentDialogs() {
  const isRechargeOpen = useRechargeStore((state) => state.isOpen);
  const isSubscriptionOpen = useSubscriptionStore((state) => state.isOpen);

  if (!isRechargeOpen && !isSubscriptionOpen) return null;

  return (
    <Suspense fallback={null}>
      {isRechargeOpen ? <RechargeDialog /> : null}
      {isSubscriptionOpen ? <SubscriptionDialog /> : null}
    </Suspense>
  );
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
        <CheckoutReturnHandler />
        <UpdateNotifier />
        <SettingsProvider>
          <DialogsProvider>
            <Routes location={backgroundLocation ?? location}>
              <Route path="/landing" element={<ExternalRedirect to={MARKETING_HOME_URL} />} />
              <Route path="/welcome" element={<ExternalRedirect to={MARKETING_HOME_URL} />} />
              <Route
                path="/changelog"
                element={<ExternalRedirect to={MARKETING_CHANGELOG_URL} />}
              />
              <Route
                path="/image-tools"
                element={<ExternalRedirect to={MARKETING_IMAGE_TOOLS_URL} />}
              />
              <Route path="/privacy" element={<ExternalRedirect to={MARKETING_PRIVACY_URL} />} />
              <Route path="/terms" element={<ExternalRedirect to={MARKETING_TERMS_URL} />} />
              <Route
                path={ROUTES.SHOWCASE_GETTING_STARTED}
                element={<ExternalReplaceRedirect to={getFeatureGuideUrl("legacy_route")} />}
              />

              {/* OAuth popup callback — standalone, no layout */}
              <Route path="/oauth-callback" element={<OAuthCallbackPage />} />

              <Route
                path={ROUTES.REVIEW}
                element={
                  <Suspense fallback={<LoadingScreen />}>
                    <ReviewPage />
                  </Suspense>
                }
              />
              <Route
                path={ROUTES.REVIEW_INVITE}
                element={
                  <Suspense fallback={<LoadingScreen />}>
                    <ReviewInvitePage />
                  </Suspense>
                }
              />

              {/* Auth routes */}
              <Route element={<PublicLayout />}>
                <Route path={ROUTES.LOGIN} element={<LoginPage />} />
                <Route path="/register" element={<Navigate to={ROUTES.LOGIN} replace />} />
              </Route>

              {/* Low-frequency content pages */}
              <Route element={<ContentLayout />}>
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
                  path={ROUTES.BRAND_KITS}
                  element={
                    <Suspense fallback={<LoadingScreen />}>
                      <BrandKitsPage />
                    </Suspense>
                  }
                />
                <Route
                  path={ROUTES.BRAND_KIT_NEW}
                  element={
                    <Suspense fallback={<LoadingScreen />}>
                      <BrandKitEditorPage />
                    </Suspense>
                  }
                />
                <Route
                  path={ROUTES.BRAND_KIT_DETAIL}
                  element={
                    <Suspense fallback={<LoadingScreen />}>
                      <BrandKitEditorPage />
                    </Suspense>
                  }
                />
                <Route
                  path={ROUTES.ASSETS}
                  element={
                    <Suspense fallback={<LoadingScreen />}>
                      <AssetsPage />
                    </Suspense>
                  }
                />
                <Route
                  path={ROUTES.MOODBOARDS}
                  element={
                    <Suspense fallback={<LoadingScreen />}>
                      <MoodboardsPage />
                    </Suspense>
                  }
                />
                <Route
                  path={ROUTES.MOODBOARD_DETAIL}
                  element={
                    <Suspense fallback={<LoadingScreen />}>
                      <MoodboardDetailPage />
                    </Suspense>
                  }
                />
                <Route path="/projects/*" element={<Navigate to={ROUTES.PROJECTS} replace />} />
                <Route
                  path={ROUTES.EXPLORE}
                  element={
                    <Suspense fallback={<LoadingScreen />}>
                      <ExplorePage />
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
              <Route path="/canvas" element={<Navigate to={ROUTES.PROJECTS} replace />} />
              <Route path="/brand-setup" element={<Navigate to={ROUTES.PROJECTS} replace />} />
              <Route path="/u" element={<Navigate to={ROUTES.HOME} replace />} />
              <Route path="/canvas/*" element={<Navigate to={ROUTES.PROJECTS} replace />} />
              <Route path="/brand-setup/*" element={<Navigate to={ROUTES.PROJECTS} replace />} />
              <Route path="/explore/*" element={<Navigate to={ROUTES.EXPLORE} replace />} />
              <Route path="/u/*" element={<Navigate to={ROUTES.HOME} replace />} />
              {AgentPanelLabPage ? (
                <Route
                  path="/dev/agent-panel-lab"
                  element={
                    <Suspense fallback={<LoadingScreen />}>
                      <AgentPanelLabPage />
                    </Suspense>
                  }
                />
              ) : null}
              {DecomposeLabPage ? (
                <Route
                  path="/dev/decompose-lab"
                  element={
                    <Suspense fallback={<LoadingScreen />}>
                      <DecomposeLabPage />
                    </Suspense>
                  }
                />
              ) : null}
              {LayerAgentLabPage ? (
                <Route
                  path="/dev/layer-agent-lab"
                  element={
                    <Suspense fallback={<LoadingScreen />}>
                      <LayerAgentLabPage />
                    </Suspense>
                  }
                />
              ) : null}
              {EditTextLabPage ? (
                <Route
                  path="/dev/edit-text-lab"
                  element={
                    <Suspense fallback={<LoadingScreen />}>
                      <EditTextLabPage />
                    </Suspense>
                  }
                />
              ) : null}

              {/* Protected routes - Canvas (full screen) */}
              <Route element={<CanvasLayout />}>
                <Route
                  path={ROUTES.CANVAS_NEW}
                  element={
                    <Suspense fallback={<LoadingScreen />}>
                      <CanvasNewPage />
                    </Suspense>
                  }
                />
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
            <AppEntryDialogs />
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
            <GlobalPaymentDialogs />
          </DialogsProvider>
        </SettingsProvider>
      </QueryClientProvider>
    </ErrorBoundary>
  );
}

export default App;
