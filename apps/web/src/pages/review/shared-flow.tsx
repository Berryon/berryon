import { ArrowsClockwiseIcon, CopyIcon, EyeIcon } from "@phosphor-icons/react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { ReactFlowProvider } from "@xyflow/react";
import { type ReactNode, useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import { Link, useLocation, useNavigate, useParams } from "react-router";
import { toast } from "sonner";
import { TopBarEnd, TopBarPill, TopBarStart } from "@/components/canvas/canvas-top-bar-parts";
import { BerryonLoader } from "@/components/common/berryon-loader";
import { LogoIcon } from "@/components/common/logo";
import {
  FlowCommentsButton,
  FlowCommentsDrawer,
  FlowCommentsLayer,
} from "@/components/node-flow/flow-comments";
import { useFlowComments } from "@/components/node-flow/use-flow-comments";
import { Button } from "@/components/ui/button";
import { projectKeys } from "@/hooks/project-cache";
import { ApiError, quietApi, unwrap } from "@/lib/api";
import { accountRequest, getCurrentUserId, useSession } from "@/lib/auth-client";
import { getNodeFlowRoute, ROUTES } from "@/lib/routes";
import { cn } from "@/lib/utils";
import { SharedFlowCanvas } from "./shared-flow-canvas";

function Notice({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="absolute inset-0 flex flex-col items-center justify-center gap-4 p-6 text-center">
      <h1 className="font-medium text-xl">{title}</h1>
      {children}
    </section>
  );
}

function Viewer({ projectId, token }: { projectId: string; token: string }) {
  const { t } = useTranslation("nodeFlow");
  const navigate = useNavigate();
  const client = useQueryClient();
  const location = useLocation();
  const { data: session, isPending } = useSession();
  const [mutationId] = useState(() => crypto.randomUUID());
  const api = quietApi.api["project-review"].flow;
  const view = useQuery({
    queryKey: ["shared-flow", projectId, token],
    queryFn: ({ signal }) =>
      unwrap(api.view.$post({ json: { projectId, token } }, { init: { signal } })),
    retry: false,
    gcTime: 0,
    staleTime: 0,
    refetchInterval: (query) => (query.state.error ? false : 5000),
  });
  const copy = useMutation({
    mutationFn: (userId: string) =>
      unwrap(api.copy.$post({ json: { projectId, token, mutationId } }, accountRequest(userId))),
    onSuccess: (_, userId) => {
      void client.invalidateQueries({ queryKey: projectKeys(userId).lists() });
    },
    onError: (error) => {
      toast.error(
        t(
          error instanceof ApiError && error.status === 402
            ? "sharing.quota"
            : "sharing.copyFailed",
        ),
      );
      void view.refetch();
    },
  });
  const [commentsOpen, setCommentsOpen] = useState(false);
  const comments = useFlowComments({
    projectId,
    token,
    nodes: view.data?.nodes ?? [],
    open: commentsOpen,
    onOpenChange: setCommentsOpen,
  });
  const ended = comments.review.connection === "ended";
  const { refetch } = view;
  useEffect(() => {
    if (ended) void refetch();
  }, [ended, refetch]);
  const signIn = () => navigate(ROUTES.LOGIN, { state: { from: location } });
  if (view.error instanceof ApiError && view.error.status === 404)
    return (
      <Notice title={t("sharing.ended")}>
        <Button asChild variant="secondary" className="rounded-full">
          <Link to={ROUTES.HOME}>{t("sharing.home")}</Link>
        </Button>
      </Notice>
    );
  if (!view.data && view.isError)
    return (
      <Notice title={t("sharing.loadFailed")}>
        <Button variant="secondary" className="rounded-full" onClick={() => view.refetch()}>
          <ArrowsClockwiseIcon aria-hidden />
          {t("sharing.retry")}
        </Button>
      </Notice>
    );
  if (!view.data)
    return (
      <div className="absolute inset-0 grid place-items-center">
        <BerryonLoader size="region" label={t("sharing.loading")} />
      </div>
    );
  return (
    <div className={cn("contents", commentsOpen && "md:[--right-drawer-inset:280px]")}>
      <SharedFlowCanvas projectId={projectId} flow={view.data} covered={commentsOpen}>
        <FlowCommentsLayer comments={comments} />
      </SharedFlowCanvas>
      <TopBarStart hiddenOnPhone={commentsOpen}>
        <div className="pointer-events-auto min-w-0 rounded-full border border-border/80 bg-popover/75 px-4 py-1 backdrop-blur-md">
          <h1 className="max-w-48 truncate font-medium text-[13px] sm:max-w-72">
            {view.data.name}
          </h1>
          <p className="flex items-center gap-1 text-[11px] text-muted-foreground">
            <EyeIcon aria-hidden />
            {t("sharing.readonly")}
          </p>
        </div>
      </TopBarStart>
      <TopBarEnd hiddenOnPhone={commentsOpen}>
        <FlowCommentsButton comments={comments} />
        {view.data.allowCopy ? (
          <Button
            className="rounded-full px-3 sm:px-4"
            disabled={copy.isPending || isPending}
            onClick={() =>
              session
                ? copy.mutate(session.user.id, {
                    onSuccess: (data, userId) => {
                      if (getCurrentUserId() === userId) navigate(getNodeFlowRoute(data.projectId));
                    },
                  })
                : signIn()
            }
          >
            <CopyIcon aria-hidden />
            <span className="max-sm:sr-only">{t(session ? "sharing.copy" : "sharing.login")}</span>
          </Button>
        ) : (
          <TopBarPill>
            <Link
              to={ROUTES.HOME}
              className="flex h-7 items-center gap-1.5 rounded-full px-2 text-[12px] text-muted-foreground outline-none hover:text-foreground focus-visible:ring-1 focus-visible:ring-ring"
            >
              <LogoIcon className="h-4 w-4" />
              {t("sharing.madeWith")}
            </Link>
          </TopBarPill>
        )}
      </TopBarEnd>
      <FlowCommentsDrawer comments={comments} onSignIn={signIn} />
    </div>
  );
}

export default function SharedFlowPage() {
  const { projectId = "" } = useParams();
  const { hash } = useLocation();
  return (
    <main className="fixed inset-0 overflow-hidden bg-background text-foreground">
      <ReactFlowProvider key={projectId + hash}>
        <Viewer projectId={projectId} token={hash.slice(1)} />
      </ReactFlowProvider>
    </main>
  );
}
