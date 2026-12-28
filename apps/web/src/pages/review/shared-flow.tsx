import { ArrowsOutIcon, CopyIcon, EyeIcon, MinusIcon, PlusIcon } from "@phosphor-icons/react";
import type { SharedFlow, SharedFlowNode } from "@repo/shared";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Background, Panel, Position, ReactFlow, useReactFlow } from "@xyflow/react";
import { createElement, useMemo, useState } from "react";
import { useTranslation } from "react-i18next";
import { useLocation, useNavigate, useParams } from "react-router";
import { toast } from "sonner";
import { CdnImage } from "@/components/common/cdn-image";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogTitle } from "@/components/ui/dialog";
import { env } from "@/env";
import { projectKeys } from "@/hooks/project-cache";
import { ApiError, quietApi, unwrap } from "@/lib/api";
import { accountRequest, getCurrentUserId, useSession } from "@/lib/auth-client";
import { getNodeFlowRoute, ROUTES } from "@/lib/routes";
import "@xyflow/react/dist/style.css";

function mediaUrl(projectId: string, media: string) {
  return `${env.VITE_API_URL}/api/project-review/flow/media?${new URLSearchParams({ projectId, media })}`;
}

function Media({
  node,
  projectId,
  detail = false,
}: {
  node: SharedFlowNode;
  projectId: string;
  detail?: boolean;
}) {
  if (!node.media) return null;
  const src = mediaUrl(projectId, node.media);
  const className = detail
    ? "max-h-[55dvh] w-full rounded-xl object-contain"
    : "min-h-0 w-full flex-1 object-cover";
  if (node.type === "audio")
    return detail
      ? createElement("audio", {
          controls: true,
          src,
          className: "w-full",
          "aria-label": node.title,
        })
      : null;
  if (node.type === "video" || node.type === "playlist")
    return (
      <video
        playsInline
        muted={!detail}
        controls={detail}
        preload="metadata"
        className={className}
        src={src}
      />
    );
  return <CdnImage alt={node.title} loading="lazy" className={className} src={src} />;
}

function ViewControls({ browse }: { browse: () => void }) {
  const { zoomIn, zoomOut, fitView } = useReactFlow();
  const { t } = useTranslation("nodeFlow");
  return (
    <Panel
      position="bottom-center"
      className="flex items-center gap-1 rounded-2xl border border-border bg-card p-1 shadow-lg"
    >
      <Button
        variant="ghost"
        size="icon"
        aria-label={t("sharing.zoomOut")}
        onClick={() => zoomOut()}
      >
        <MinusIcon />
      </Button>
      <Button variant="ghost" size="icon" aria-label={t("sharing.zoomIn")} onClick={() => zoomIn()}>
        <PlusIcon />
      </Button>
      <Button
        variant="ghost"
        size="icon"
        aria-label={t("sharing.fit")}
        onClick={() => fitView({ padding: 0.2 })}
      >
        <ArrowsOutIcon />
      </Button>
      <Button size="sm" variant="secondary" onClick={browse}>
        {t("sharing.browse")}
      </Button>
    </Panel>
  );
}

export function SharedFlowCanvas({ projectId, flow }: { projectId: string; flow: SharedFlow }) {
  const { t } = useTranslation("nodeFlow");
  const [active, setActive] = useState<number | null>(null);
  const node = active === null ? undefined : flow.nodes[active];
  const nodes = useMemo(
    () =>
      flow.nodes.map((item, index) => ({
        id: item.id,
        position: item.position,
        sourcePosition: Position.Right,
        targetPosition: Position.Left,
        style: {
          ...(item.size ?? {
            width: ["video", "playlist", "audio"].includes(item.type) ? 444 : 250,
            height: 250,
          }),
          padding: 0,
          border: 0,
          background: "transparent",
        },
        data: {
          label: (
            <button
              type="button"
              className="pointer-events-auto flex h-full w-full flex-col overflow-hidden rounded-2xl border border-border bg-card text-left text-foreground shadow-sm hover:border-foreground/60"
              onClick={() => setActive(index)}
            >
              <span className="w-full truncate px-4 py-3 font-medium text-base">
                {item.title || item.type}
              </span>
              <Media node={item} projectId={projectId} />
              <span className="line-clamp-4 shrink-0 whitespace-pre-wrap break-words px-4 pb-2 text-muted-foreground text-sm">
                {item.text || item.prompt}
              </span>
            </button>
          ),
        },
      })),
    [flow.nodes, projectId],
  );
  if (!nodes.length)
    return <div className="m-auto text-muted-foreground">{t("sharing.empty")}</div>;
  return (
    <>
      <ReactFlow
        nodes={nodes}
        edges={flow.edges}
        nodesDraggable={false}
        nodesConnectable={false}
        elementsSelectable={false}
        nodesFocusable={false}
        edgesFocusable={false}
        deleteKeyCode={null}
        selectionKeyCode={null}
        minZoom={0.01}
        maxZoom={3}
        fitView
        fitViewOptions={{ padding: 0.2, maxZoom: 1.3 }}
        colorMode="system"
        onlyRenderVisibleElements
      >
        <Background />
        <ViewControls browse={() => setActive(0)} />
      </ReactFlow>
      <Dialog
        open={!!node}
        onOpenChange={(open) => {
          if (!open) setActive(null);
        }}
      >
        {node && active !== null && (
          <DialogContent
            className="max-h-[92dvh] w-[calc(100%-1.5rem)] max-w-3xl grid-rows-[auto_minmax(0,1fr)_auto] gap-3 p-4 sm:p-6"
            closeLabel={t("sharing.close")}
            aria-describedby={undefined}
          >
            <DialogTitle className="truncate pr-9">{node.title || node.type}</DialogTitle>
            <div
              key={node.id}
              className="min-w-0 space-y-4 overflow-y-auto whitespace-pre-wrap break-words text-base leading-relaxed"
            >
              <Media node={node} projectId={projectId} detail />
              {node.text && <p>{node.text}</p>}
              {node.prompt && (
                <div>
                  <h3 className="text-muted-foreground text-sm">{t("sharing.prompt")}</h3>
                  {node.prompt}
                </div>
              )}
              {node.negativePrompt && (
                <div>
                  <h3 className="text-muted-foreground text-sm">{t("sharing.negative")}</h3>
                  {node.negativePrompt}
                </div>
              )}
              {Array.from(
                new Map(node.references.map((ref) => [ref.media ?? ref.title, ref])).values(),
              ).map(({ media, title }) => (
                <figure key={media ?? title}>
                  {media && (
                    <CdnImage
                      className="max-h-60 rounded-lg object-contain"
                      src={mediaUrl(projectId, media)}
                      alt={title}
                    />
                  )}
                  <figcaption className="text-muted-foreground text-sm">{title}</figcaption>
                </figure>
              ))}
            </div>
            <div className="flex items-center justify-between text-muted-foreground text-sm">
              <Button variant="secondary" disabled={!active} onClick={() => setActive(active - 1)}>
                {t("sharing.prev")}
              </Button>
              {active + 1} / {nodes.length}
              <Button
                variant="secondary"
                disabled={active === nodes.length - 1}
                onClick={() => setActive(active + 1)}
              >
                {t("sharing.next")}
              </Button>
            </div>
          </DialogContent>
        )}
      </Dialog>
    </>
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
  if (view.error instanceof ApiError && view.error.status === 404)
    return <p className="m-auto">{t("sharing.ended")}</p>;
  if (view.isError)
    return (
      <div className="m-auto space-y-4 text-center">
        <p>{t("sharing.loadFailed")}</p>
        <Button onClick={() => view.refetch()}>{t("sharing.retry")}</Button>
      </div>
    );
  if (!view.data) return <p className="m-auto">{t("sharing.loading")}</p>;
  return (
    <>
      <header className="flex items-center gap-3 border-border border-b bg-card px-4 py-3">
        <div className="min-w-0 flex-1">
          <h1 className="truncate font-medium">{view.data.name}</h1>
          <p className="flex items-center gap-1 text-muted-foreground text-xs">
            <EyeIcon />
            {t("sharing.readonly")}
          </p>
        </div>
        {view.data.allowCopy && (
          <Button
            size="sm"
            disabled={copy.isPending || isPending}
            onClick={() =>
              session
                ? copy.mutate(session.user.id, {
                    onSuccess: (data, userId) => {
                      if (getCurrentUserId() === userId) navigate(getNodeFlowRoute(data.projectId));
                    },
                  })
                : navigate(ROUTES.LOGIN, { state: { from: location } })
            }
          >
            <CopyIcon />
            {t(session ? "sharing.copy" : "sharing.login")}
          </Button>
        )}
      </header>
      <div className="flex min-h-0 flex-1">
        <SharedFlowCanvas projectId={projectId} flow={view.data} />
      </div>
    </>
  );
}

export default function SharedFlowPage() {
  const { projectId = "" } = useParams();
  const { hash } = useLocation();
  return (
    <main className="flex h-dvh flex-col bg-background text-foreground">
      <Viewer key={projectId + hash} projectId={projectId} token={hash.slice(1)} />
    </main>
  );
}
