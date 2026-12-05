import { QueryClientProvider } from "@tanstack/react-query";
import { lazy, type ReactNode, Suspense, useEffect } from "react";
import { type Location, Navigate, Route, Routes, useLocation } from "react-router";
import { siteUrl } from "../marketing/lib/routes";
import { CheckoutReturnHandler } from "./components/common/checkout-return-handler";
import { DialogsProvider } from "./components/common/dialogs";
import { PaymentDialogLoading } from "./components/common/payment-dialog-loading";
import { UpdateNotifier } from "./components/common/update-notifier";
import { ErrorBoundary } from "./components/error-boundary";
import { AppEntryDialogs } from "./components/layout/app-entry-dialogs";
import { LoadingScreen } from "./components/loading-screen";
import { ContentSuspense } from "./components/routing/content-suspense";
import { ExternalReplaceRedirect } from "./components/routing/external-replace-redirect";
import { SettingsProvider } from "./components/settings/settings-context";
import { useCanvasGestureGuard } from "./hooks/use-canvas-gesture-guard";
import { useCaptureInviteCode } from "./hooks/use-capture-invite-code";
// Layouts
import { AppLayout } from "./layouts/app-layout";
import { CanvasLayout } from "./layouts/canvas-layout";
import { ContentLayout } from "./layouts/content-layout";
import { type AppRouteDefinition, type AppRouteId, appRoutes } from "./lib/app-route-config";
import { preloadCanvasPageChunk, preloadNodeFlowPageChunk } from "./lib/canvas-prefetch";
import { getFeatureGuideUrl } from "./lib/feature-guide";
import { queryClient } from "./lib/query-client";
import { ROUTES } from "./lib/routes";
import { ExploreDetailRoute } from "./pages/explore/explore-detail-route";
import { HomePage } from "./pages/home";
import { useRechargeStore } from "./stores/use-recharge-store";
import { useSubscriptionStore } from "./stores/use-subscription-store";

const LoginPage = lazy(() => import("./pages/login").then((m) => ({ default: m.LoginPage })));
const NotFoundPage = lazy(() =>
  import("./pages/not-found").then((m) => ({ default: m.NotFoundPage })),
);
const OAuthCallbackPage = lazy(() =>
  import("./pages/oauth-callback").then((m) => ({ default: m.OAuthCallbackPage })),
);

const ReviewPage = lazy(() =>
  import("./pages/review/index").then((m) => ({ default: m.ReviewPage })),
);
const ReviewInvitePage = lazy(() =>
  import("./pages/review/invite").then((m) => ({ default: m.InvitePage })),
);

// Canvas Pages (lazy-loaded to keep tldraw out of initial bundle)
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
const CanvasPage = lazy(() => preloadCanvasPageChunk().then((m) => ({ default: m.CanvasPage })));
const CanvasNewPage = lazy(() =>
  import("./pages/canvas/new").then((m) => ({ default: m.CanvasNewPage })),
);
const NodeFlowNewPage = lazy(() =>
  import("./pages/node-flow/new").then((m) => ({ default: m.NodeFlowNewPage })),
);
const NodeFlowPage = lazy(() =>
  preloadNodeFlowPageChunk().then((m) => ({ default: m.NodeFlowPage })),
);
const BrandSetupPage = lazy(() =>
  import("./pages/brand-setup/index").then((m) => ({ default: m.BrandSetupPage })),
);
const ExplorePage = lazy(() =>
  import("./pages/explore/index").then((m) => ({ default: m.ExplorePage })),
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

const MARKETING_HOME_URL = siteUrl("/");
const MARKETING_CHANGELOG_URL = siteUrl("/changelog");
const MARKETING_IMAGE_TOOLS_URL = siteUrl("/image-tools");
const MARKETING_PRIVACY_URL = siteUrl("/privacy");
const MARKETING_TERMS_URL = siteUrl("/terms");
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
const PdpBoardLabPage = areDevLabsEnabled
  ? lazy(() => import("./pages/dev/pdp-board-lab").then((m) => ({ default: m.PdpBoardLabPage })))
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
    <Suspense fallback={<PaymentDialogLoading />}>
      {isRechargeOpen ? <RechargeDialog /> : null}
      {isSubscriptionOpen ? <SubscriptionDialog /> : null}
    </Suspense>
  );
}

function loadingPage(page: ReactNode) {
  return <Suspense fallback={<LoadingScreen />}>{page}</Suspense>;
}

function loadingContent(page: ReactNode) {
  return <ContentSuspense>{page}</ContentSuspense>;
}

const routeElements = {
  landing: <ExternalRedirect to={MARKETING_HOME_URL} />,
  welcome: <ExternalRedirect to={MARKETING_HOME_URL} />,
  changelog: <ExternalRedirect to={MARKETING_CHANGELOG_URL} />,
  imageTools: <ExternalRedirect to={MARKETING_IMAGE_TOOLS_URL} />,
  privacy: <ExternalRedirect to={MARKETING_PRIVACY_URL} />,
  terms: <ExternalRedirect to={MARKETING_TERMS_URL} />,
  gettingStarted: <ExternalReplaceRedirect to={getFeatureGuideUrl("legacy_route")} />,
  oauthCallback: loadingPage(<OAuthCallbackPage />),
  review: loadingPage(<ReviewPage />),
  reviewInvite: loadingPage(<ReviewInvitePage />),
  login: loadingPage(<LoginPage />),
  register: <Navigate to={ROUTES.LOGIN} replace />,
  contentLayout: <ContentLayout />,
  profile: loadingContent(<ProfileRoute />),
  home: <HomePage />,
  exploreDetail: loadingPage(<ExploreDetailRoute presentation="page" />),
  appLayout: <AppLayout />,
  projects: loadingContent(<ProjectsPage />),
  brandKits: loadingContent(<BrandKitsPage />),
  brandKitNew: loadingContent(<BrandKitEditorPage />),
  brandKitDetail: loadingContent(<BrandKitEditorPage />),
  assets: loadingContent(<AssetsPage />),
  moodboards: loadingContent(<MoodboardsPage />),
  moodboardDetail: loadingContent(<MoodboardDetailPage />),
  legacyProjects: <Navigate to={ROUTES.PROJECTS} replace />,
  explore: loadingContent(<ExplorePage />),
  admin: loadingContent(<AdminPage />),
  legacySettings: <LegacySettingsRedirect />,
  legacyCanvasBase: <Navigate to={ROUTES.PROJECTS} replace />,
  legacyBrandSetupBase: <Navigate to={ROUTES.PROJECTS} replace />,
  legacyProfileBase: <Navigate to={ROUTES.HOME} replace />,
  legacyCanvas: <Navigate to={ROUTES.PROJECTS} replace />,
  legacyBrandSetup: <Navigate to={ROUTES.PROJECTS} replace />,
  legacyExplore: <Navigate to={ROUTES.EXPLORE} replace />,
  legacyProfile: <Navigate to={ROUTES.HOME} replace />,
  agentPanelLab: AgentPanelLabPage ? loadingPage(<AgentPanelLabPage />) : null,
  decomposeLab: DecomposeLabPage ? loadingPage(<DecomposeLabPage />) : null,
  layerAgentLab: LayerAgentLabPage ? loadingPage(<LayerAgentLabPage />) : null,
  editTextLab: EditTextLabPage ? loadingPage(<EditTextLabPage />) : null,
  pdpBoardLab: PdpBoardLabPage ? loadingPage(<PdpBoardLabPage />) : null,
  canvasLayout: <CanvasLayout />,
  canvasNew: loadingPage(<CanvasNewPage />),
  flowNew: loadingPage(<NodeFlowNewPage />),
  flow: loadingPage(<NodeFlowPage />),
  brandSetup: loadingPage(<BrandSetupPage />),
  canvas: loadingPage(<CanvasPage />),
  notFound: loadingPage(<NotFoundPage />),
} satisfies Record<AppRouteId, ReactNode>;

const routes = appRoutes(areDevLabsEnabled);
const modalRoutes = routes.filter((route) => route.modal);
const modalRouteElements = {
  ...routeElements,
  exploreDetail: <ExploreDetailRoute presentation="modal" />,
};

function renderRoutes(
  definitions: AppRouteDefinition[],
  elements: Record<AppRouteId, ReactNode>,
): ReactNode {
  return definitions.map((route) => (
    <Route key={route.id} path={route.path} element={elements[route.id]}>
      {route.children ? renderRoutes(route.children, elements) : null}
    </Route>
  ));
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
              {renderRoutes(routes, routeElements)}
            </Routes>
            <AppEntryDialogs />
            {backgroundLocation ? (
              <Routes>{renderRoutes(modalRoutes, modalRouteElements)}</Routes>
            ) : null}
            <GlobalPaymentDialogs />
          </DialogsProvider>
        </SettingsProvider>
      </QueryClientProvider>
    </ErrorBoundary>
  );
}

export default App;
