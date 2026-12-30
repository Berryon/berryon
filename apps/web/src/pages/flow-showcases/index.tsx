import { Plus, Video } from "@phosphor-icons/react";
import { useEffect, useRef } from "react";
import { useTranslation } from "react-i18next";
import { Link, useLocation, useNavigate, useSearchParams } from "react-router";
import { toast } from "sonner";
import { Skeleton } from "@/components/common/berryon-loader";
import { BetaBadge } from "@/components/common/beta-badge";
import { FlowShowcaseCard } from "@/components/flow-showcase/flow-showcase-card";
import { FlowShowcaseDetailDialog } from "@/components/flow-showcase/flow-showcase-detail-dialog";
import { FlowShowcaseGrid } from "@/components/flow-showcase/flow-showcase-grid";
import { VideoWorkspaceGate } from "@/components/flow-showcase/video-workspace-gate";
import { AppContentShell } from "@/components/layout/app-content-shell";
import { ProjectGrid } from "@/components/projects/project-grid";
import { Button } from "@/components/ui/button";
import { Card, CardDescription, CardTitle } from "@/components/ui/card";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { useFlowShowcases } from "@/hooks/use-flow-showcases";
import { useInfiniteProjects } from "@/hooks/use-projects";
import { useUserMe } from "@/hooks/use-user-me";
import { formatCount } from "@/i18n/format";
import {
  mergeProjectListPages,
  PROJECT_LIST_PAGE_SIZE,
  projectListPagination,
} from "@/lib/project-list-view";
import { ROUTES } from "@/lib/routes";
import { parseVideoTab, resolveVideoTab } from "@/lib/video-workspace";
import { videoWorkspaceExtension } from "@/lib/video-workspace-extension";

const SELECTED_PARAM = "template";
const TAB_PARAM = "tab";

const SKELETON_IDS = ["video-skeleton-1", "video-skeleton-2", "video-skeleton-3"];

/** `/flows`: the Video workspace. The user's own videos, and finished films to start from. */
export function VideoPage() {
  const { data: user, isPending } = useUserMe();
  return (
    <VideoWorkspaceGate user={user} pending={isPending}>
      <VideoWorkspace isAdmin={user?.isAdmin === true} />
    </VideoWorkspaceGate>
  );
}

function withoutSelection(current: URLSearchParams): URLSearchParams {
  const next = new URLSearchParams(current);
  next.delete(SELECTED_PARAM);
  return next;
}

function VideoWorkspace({ isAdmin }: { isAdmin: boolean }) {
  const { t, i18n } = useTranslation(["projects", "common"]);
  const language = i18n.resolvedLanguage === "zh-CN" ? "zh-CN" : "en";
  const [params, setParams] = useSearchParams();
  const myVideos = useInfiniteProjects({ editorType: "flow" }, { limit: PROJECT_LIST_PAGE_SIZE });
  const pages = myVideos.data?.pages ?? [];
  const projects = mergeProjectListPages(pages);
  const tab = resolveVideoTab({
    requested: params.get(TAB_PARAM),
    hasTemplateParam: params.has(SELECTED_PARAM),
    myVideoCount: myVideos.data ? projects.length : undefined,
    myVideosFailed: myVideos.isError,
  });

  const selectTab = (value: string) => {
    const next = parseVideoTab(value);
    if (!next) return;
    setParams(
      (current) => {
        const updated = new URLSearchParams(current);
        updated.set(TAB_PARAM, next);
        return updated;
      },
      { replace: true },
    );
  };

  return (
    <AppContentShell as="div" maxWidth="wide" spacing="compact">
      <section aria-labelledby="video-title">
        <div className="mb-5 flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
          <div className="min-w-0">
            <h1
              id="video-title"
              className="flex items-center gap-2 text-2xl font-semibold tracking-tight text-foreground sm:text-3xl"
            >
              {t("video.title")}
              <BetaBadge label={t("app:sidebar.betaLabel")} />
            </h1>
            <p className="mt-1.5 text-sm text-muted-foreground">{t("video.subtitle")}</p>
          </div>
          <Button asChild className="shrink-0 self-start">
            <Link to={ROUTES.FLOW_NEW}>
              <Plus weight="bold" aria-hidden="true" />
              {t("video.newVideo")}
            </Link>
          </Button>
        </div>

        <Tabs value={tab ?? ""} onValueChange={selectTab}>
          <TabsList aria-label={t("video.tabs.label")}>
            <TabsTrigger value="mine" aria-controls="video-mine-panel" disabled={tab === null}>
              {t("video.tabs.mine")}
            </TabsTrigger>
            <TabsTrigger
              value="templates"
              aria-controls="video-templates-panel"
              disabled={tab === null}
            >
              {t("video.tabs.templates")}
            </TabsTrigger>
          </TabsList>
        </Tabs>

        <div className="mt-5">
          {tab === null ? <GridSkeleton /> : null}
          {tab === "mine" ? (
            <div id="video-mine-panel" role="tabpanel">
              <MyVideos
                query={myVideos}
                projects={projects}
                language={language}
                onBrowseTemplates={() => selectTab("templates")}
              />
            </div>
          ) : null}
          <TemplatesPanel isAdmin={isAdmin} visible={tab === "templates"} />
        </div>
      </section>
    </AppContentShell>
  );
}

function GridSkeleton() {
  return (
    <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3" aria-busy="true">
      {SKELETON_IDS.map((id) => (
        <Skeleton key={id} className="h-48 rounded-xl" />
      ))}
    </div>
  );
}

function MyVideos({
  query,
  projects,
  language,
  onBrowseTemplates,
}: {
  query: ReturnType<typeof useInfiniteProjects>;
  projects: ReturnType<typeof mergeProjectListPages>;
  language: "en" | "zh-CN";
  onBrowseTemplates: () => void;
}) {
  const { t } = useTranslation(["projects", "common"]);
  const pagination = projectListPagination(query.data?.pages ?? [], PROJECT_LIST_PAGE_SIZE);

  if (query.isPending) return <GridSkeleton />;
  if (query.isError && projects.length === 0) {
    return (
      <Card className="flex flex-col items-center justify-center border-white/10 bg-white/2 p-12 text-center">
        <CardTitle className="text-xl">{t("common:errors.unexpected")}</CardTitle>
        <Button
          className="mt-6"
          variant="outline"
          disabled={query.isFetching}
          onClick={() => void query.refetch()}
        >
          {t("page.retry")}
        </Button>
      </Card>
    );
  }
  if (projects.length === 0) {
    return (
      <Card className="flex flex-col items-center justify-center border-white/10 bg-white/2 p-12 text-center">
        <Video className="h-12 w-12 text-muted-foreground" aria-hidden />
        <CardTitle className="mt-4 text-xl">{t("video.emptyTitle")}</CardTitle>
        <CardDescription className="mt-1">{t("video.emptyDescription")}</CardDescription>
        <div className="mt-6 flex flex-wrap justify-center gap-2">
          <Button asChild>
            <Link to={ROUTES.FLOW_NEW}>
              <Plus weight="bold" aria-hidden="true" />
              {t("video.newVideo")}
            </Link>
          </Button>
          <Button type="button" variant="outline" onClick={onBrowseTemplates}>
            {t("video.browseTemplates")}
          </Button>
        </div>
      </Card>
    );
  }
  return (
    <div>
      <ProjectGrid projects={projects} language={language} />
      {pagination.hasMore && (
        <div className="mt-6 flex flex-col items-center gap-2">
          {query.isFetchNextPageError && (
            <p role="alert" className="text-sm text-destructive">
              {t("common:errors.unexpected")}
            </p>
          )}
          <Button
            type="button"
            variant="outline"
            disabled={query.isFetchingNextPage}
            onClick={() => {
              if (!query.isFetchingNextPage) void query.fetchNextPage();
            }}
          >
            {query.isFetchingNextPage ? t("common:status.loading") : t("page.loadMore")}
            {!query.isFetchingNextPage && (
              <span className="text-muted-foreground">
                ({formatCount(pagination.remaining, language)})
              </span>
            )}
          </Button>
        </div>
      )}
    </div>
  );
}

/** Router state marking a `?template=` entry the gallery pushed itself, so closing can go back. */
interface GalleryLocationState {
  showcaseFromGallery?: boolean;
}

/**
 * The template gallery. Its detail dialog stays mounted whatever the tab, so a `?template=` link
 * and Back/close behave exactly as they did on the old gallery page.
 */
function TemplatesPanel({ isAdmin, visible }: { isAdmin: boolean; visible: boolean }) {
  const { t, i18n } = useTranslation("nodeFlow");
  const locale = i18n.resolvedLanguage ?? i18n.language;
  const navigate = useNavigate();
  const location = useLocation();
  const [params, setParams] = useSearchParams();
  const triggerRef = useRef<HTMLButtonElement | null>(null);
  const query = useFlowShowcases(visible || params.has(SELECTED_PARAM));
  const items = query.data?.items;
  const { Gallery } = videoWorkspaceExtension;
  const selectedId = params.get(SELECTED_PARAM);
  const selected = items?.find((item) => item.id === selectedId) ?? null;
  const openedFromGallery = (location.state as GalleryLocationState | null)?.showcaseFromGallery;

  const dropSelection = () => setParams(withoutSelection, { replace: true });
  // Opening from a card pushes an entry, so Back closes the dialog instead of leaving `/flows`.
  const open = (id: string) =>
    setParams(
      (current) => {
        const next = new URLSearchParams(current);
        next.set(SELECTED_PARAM, id);
        return next;
      },
      { state: { showcaseFromGallery: true } satisfies GalleryLocationState },
    );
  // Closing mirrors Back when this entry was pushed; a deep link has nothing behind it to return
  // to, so it swaps the param out in place.
  const close = () => {
    if (openedFromGallery) navigate(-1);
    else dropSelection();
  };

  // A `?template=` id that is unknown, or no longer visible, drops the param and says so. Ids seen
  // in the list are remembered so a template deleted from the open dialog is not reported as missing.
  const seenIds = useRef(new Set<string>());
  for (const item of items ?? []) seenIds.current.add(item.id);
  const unavailable =
    query.isSuccess && selectedId !== null && !selected && !seenIds.current.has(selectedId);
  useEffect(() => {
    if (!unavailable) return;
    toast.info(t("showcase.unavailable"), { id: "flow-showcase-unavailable" });
    setParams(withoutSelection, { replace: true });
  }, [unavailable, t, setParams]);

  return (
    <>
      {visible ? (
        <div id="video-templates-panel" role="tabpanel">
          {Gallery && <Gallery />}
          {items?.length ? (
            <p className="mb-4 max-w-2xl text-sm text-muted-foreground">{t("showcase.subtitle")}</p>
          ) : null}
          {(!Gallery || !items || items.length > 0) && (
            <FlowShowcaseGrid
              items={items}
              loading={query.isPending}
              error={query.isError}
              onRetry={() => void query.refetch()}
              renderCard={(showcase, index, layout) => (
                <FlowShowcaseCard
                  key={showcase.id}
                  showcase={showcase}
                  locale={locale}
                  priority={index < 3}
                  coverSizes={layout.coverSizes}
                  onOpen={(item, trigger) => {
                    triggerRef.current = trigger;
                    open(item.id);
                  }}
                />
              )}
            />
          )}
        </div>
      ) : null}
      <FlowShowcaseDetailDialog
        showcase={selected}
        locale={locale}
        isAdmin={isAdmin}
        onClose={close}
        onCloseAutoFocus={(event) => {
          event.preventDefault();
          triggerRef.current?.focus({ preventScroll: true });
        }}
      />
    </>
  );
}
