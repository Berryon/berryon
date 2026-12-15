import { ArrowLeft } from "@phosphor-icons/react";
import { type ApiResponse, isNodeFlowDocument } from "@repo/shared";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useCallback, useEffect, useMemo, useState } from "react";
import { useTranslation } from "react-i18next";
import { Link, Navigate, useNavigate, useParams, useSearchParams } from "react-router";
import { toast } from "sonner";
import type { InitialCanvasImportMedia } from "@/components/canvas/canvas-import-media-seeder";
import { type CanvasSavePayload, TldrawCanvas } from "@/components/canvas/tldraw-canvas";
import { LoadingScreen } from "@/components/loading-screen";
import { Button } from "@/components/ui/button";
import { useBrandBrief } from "@/hooks/use-brand-brief";
import { fetchProjectById, projectKeys, useProject, useUpdateProject } from "@/hooks/use-projects";
import { ApiError, api } from "@/lib/api";
import { useSession } from "@/lib/auth-client";
import {
  buildBrandContextForAgent,
  getBrandBindingStatus,
  isReadyBrandBrief,
  shouldRedirectToBrandSetup,
} from "@/lib/brand-brief";
import { shouldSuppressCanvasEmptyStateForImport } from "@/lib/canvas-empty-state";
import {
  type CachedCanvasProjectData,
  getCachedCanvasProject,
  putCachedCanvasProject,
} from "@/lib/canvas-local-cache";
import { getMarketingToolTask } from "@/lib/marketing-tool-client";
import { getBrandSetupRoute, getNodeFlowRoute, ROUTES } from "@/lib/routes";

type MarketingImportMediaResponse = {
  media: InitialCanvasImportMedia;
};

async function fetchMarketingImportMedia(
  taskId: string,
  mediaId: string,
): Promise<InitialCanvasImportMedia> {
  if (!mediaId) {
    const task = await getMarketingToolTask(taskId);
    if (
      task?.status !== "succeeded" ||
      !task.results?.length ||
      !task.results.every((result) => result.mediaType === "image" && result.layerMetadata)
    ) {
      throw new Error("The task has no completed layer group");
    }
    return { id: taskId, mediaType: "image", r2Url: task.results[0].url, layers: task.results };
  }
  const response = await api.api["marketing-tools"]["import-media"].$post({
    json: { taskId, mediaId },
  });
  const json = (await response.json()) as ApiResponse<MarketingImportMediaResponse>;
  if (!json.success) {
    throw new Error(json.error?.message || "Failed to load marketing tool media");
  }
  return json.data.media;
}

export function CanvasPage() {
  const { t } = useTranslation(["canvas", "common"]);
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();
  const { data: session } = useSession();
  const userId = session?.user.id;
  const queryClient = useQueryClient();
  const { data: serverProject, isLoading, error } = useProject(id || "");
  const [cachedProject, setCachedProject] = useState<CachedCanvasProjectData | null>(null);

  // Local-first IndexedDB hydration: shows cached canvas in <20ms while server fetch revalidates.
  useEffect(() => {
    let active = true;
    setCachedProject(null);
    if (!id || !userId || serverProject) return;
    void getCachedCanvasProject(userId, id).then((cached) => {
      if (active && cached && cached.id === id && !isNodeFlowDocument(cached.canvasData)) {
        setCachedProject(cached);
      }
    });
    return () => {
      active = false;
    };
  }, [id, userId, serverProject]);

  // Persist authoritative canvas project snapshots to IndexedDB for instant future opens.
  useEffect(() => {
    if (!userId || !serverProject || isNodeFlowDocument(serverProject.canvasData)) return;
    putCachedCanvasProject(userId, serverProject);
  }, [userId, serverProject]);

  const project =
    serverProject ??
    (cachedProject?.id === id && cachedProject?.userId === userId ? cachedProject : undefined);
  const isFlowProject = isNodeFlowDocument(project?.canvasData);
  const {
    data: brandBriefData,
    isFetching: isBrandBriefFetching,
    isError: isBrandBriefError,
  } = useBrandBrief(isFlowProject ? undefined : id);
  const updateProject = useUpdateProject();
  const starterCaseId = searchParams.get("starterCase");
  const importMediaId = searchParams.get("importMedia");
  const marketingTaskId = searchParams.get("marketingTask");
  const brandBindingStatus = getBrandBindingStatus(
    isBrandBriefFetching,
    isBrandBriefError,
    brandBriefData?.brief,
  );
  const readyBrandBrief =
    brandBriefData?.exists && isReadyBrandBrief(brandBriefData.brief) ? brandBriefData.brief : null;
  const brandContext = useMemo(() => buildBrandContextForAgent(readyBrandBrief), [readyBrandBrief]);
  const projectImportMedia = useMemo<InitialCanvasImportMedia | null>(() => {
    if (!project || !importMediaId) return null;
    const media = project.images?.find((image) => image.id === importMediaId);
    if (!media?.r2Url) return null;
    return {
      id: media.id,
      r2Url: media.r2Url,
      mediaType: media.mediaType,
      prompt: media.prompt,
      model: media.model,
      aspectRatio: media.aspectRatio,
      imageSize: media.imageSize,
      width: media.width,
      height: media.height,
    };
  }, [importMediaId, project]);
  const shouldLoadMarketingImportMedia =
    !!project && !isFlowProject && !!marketingTaskId && !projectImportMedia;
  const {
    data: marketingImportMedia,
    isPending: isMarketingImportPending,
    isError: importFailed,
    refetch: retryImport,
  } = useQuery({
    queryKey: ["marketing-tool-import-media", marketingTaskId, importMediaId],
    queryFn: () => fetchMarketingImportMedia(marketingTaskId ?? "", importMediaId ?? ""),
    enabled: shouldLoadMarketingImportMedia,
    retry: false,
    staleTime: Number.POSITIVE_INFINITY,
  });
  useEffect(() => {
    if (!importFailed) return;
    toast.error(t("page.importLayersFailed"), {
      action: {
        label: t("page.retryImport"),
        onClick: () => {
          void retryImport();
        },
      },
    });
  }, [importFailed, retryImport, t]);
  const initialImportMedia = projectImportMedia ?? marketingImportMedia ?? null;
  const initialImportPending = shouldSuppressCanvasEmptyStateForImport({
    shouldLoadRemoteImport: shouldLoadMarketingImportMedia,
    remoteImportPending: isMarketingImportPending,
  });
  const shouldRedirect =
    !!project &&
    !isFlowProject &&
    shouldRedirectToBrandSetup(isBrandBriefFetching, isBrandBriefError, brandBriefData?.brief);

  const clearStarterCaseParam = useCallback(() => {
    if (!starterCaseId) return;
    const next = new URLSearchParams(searchParams);
    next.delete("starterCase");
    setSearchParams(next, { replace: true });
  }, [searchParams, setSearchParams, starterCaseId]);

  const clearImportMediaParam = useCallback(() => {
    if (!importMediaId && !marketingTaskId) return;
    const next = new URLSearchParams(searchParams);
    next.delete("importMedia");
    next.delete("marketingTask");
    setSearchParams(next, { replace: true });
  }, [importMediaId, marketingTaskId, searchParams, setSearchParams]);

  useEffect(() => {
    if (!project || !shouldRedirect) return;
    navigate(getBrandSetupRoute(project.id), { replace: true });
  }, [navigate, project, shouldRedirect]);

  const { mutateAsync: updateProjectAsync, mutate: updateProjectMutate } = updateProject;

  const handleFetchLatestProject = useCallback(async () => {
    const projectId = id || "";
    if (!projectId) return null;
    const latest = await fetchProjectById(projectId, userId, { noStore: true });
    queryClient.setQueryData(projectKeys(userId).detail(projectId), latest);
    return {
      canvasData: latest.canvasData,
      canvasRevision: latest.canvasRevision,
    };
  }, [id, queryClient, userId]);

  // Save canvas data (incremental delta fast-path with schema-upgrade full-snapshot fallback;
  // both paths enforce optimistic concurrency via baseRevision unless explicitly force-overwritten).
  const handleSave = useCallback(
    async ({
      document,
      session: snapshotSession,
      delta,
      baseRevision,
      forceOverwrite,
    }: CanvasSavePayload) => {
      const fullSnapshot = { document, session: snapshotSession };
      const projectId = id || "";
      const revisionGuard = !forceOverwrite && baseRevision !== undefined ? { baseRevision } : {};
      let updated: { canvasRevision?: number; reviewRevision?: number } | undefined;

      if (delta && !forceOverwrite) {
        try {
          updated = await updateProjectAsync({
            id: projectId,
            data: { canvasDelta: delta },
            localCanvasData: fullSnapshot,
          });
        } catch (saveError) {
          if (saveError instanceof ApiError && saveError.code === "CANVAS_DELTA_SCHEMA_MISMATCH") {
            updated = await updateProjectAsync({
              id: projectId,
              data: { canvasData: fullSnapshot, ...revisionGuard },
            });
          } else {
            throw saveError;
          }
        }
      } else {
        updated = await updateProjectAsync({
          id: projectId,
          data: { canvasData: fullSnapshot, ...revisionGuard },
        });
      }

      return updated;
    },
    [id, updateProjectAsync],
  );

  // Rename project
  const handleRename = useCallback(
    (newName: string) => {
      updateProjectMutate(
        { id: id || "", data: { name: newName } },
        {
          onSuccess: () => {
            toast.success(t("page.renameSuccess"));
          },
          onError: () => {
            toast.error(t("page.renameFailed"));
          },
        },
      );
    },
    [id, updateProjectMutate, t],
  );

  if (project && isFlowProject) {
    return <Navigate to={getNodeFlowRoute(project.id)} replace />;
  }

  if ((isLoading && !project) || shouldRedirect) {
    return <LoadingScreen />;
  }

  if (error || !project) {
    return (
      <div className="flex h-screen flex-col items-center justify-center gap-4">
        <p className="text-destructive">{t("page.loadProjectFailed")}</p>
        <Button asChild variant="outline">
          <Link to={ROUTES.PROJECTS}>
            <ArrowLeft className="mr-2 h-4 w-4" />
            {t("page.backToProjects")}
          </Link>
        </Button>
      </div>
    );
  }

  return (
    <TldrawCanvas
      key={project.id}
      projectId={project.id}
      projectName={project.name}
      deliverablesEnabled={project.deliverablesEnabled}
      canvasData={project.canvasData}
      canvasRevision={project.canvasRevision}
      isRevalidatingCache={!serverProject}
      supportsCanvasDelta={Boolean(project.supportsCanvasDelta)}
      onSave={handleSave}
      onFetchLatestProject={handleFetchLatestProject}
      onRename={handleRename}
      isSaving={updateProject.isPending}
      starterCaseId={starterCaseId}
      onStarterCaseSeeded={clearStarterCaseParam}
      initialImportMedia={initialImportMedia}
      initialImportPending={initialImportPending}
      onInitialImportMediaHandled={clearImportMediaParam}
      brandBrief={readyBrandBrief}
      brandContext={brandContext}
      brandBindingStatus={brandBindingStatus}
    />
  );
}
