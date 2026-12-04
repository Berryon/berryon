import { ArrowLeft } from "@phosphor-icons/react";
import { type ApiResponse, isNodeFlowDocument } from "@repo/shared";
import { useQuery } from "@tanstack/react-query";
import { useCallback, useEffect, useMemo } from "react";
import { useTranslation } from "react-i18next";
import { Link, Navigate, useNavigate, useParams, useSearchParams } from "react-router";
import { toast } from "sonner";
import type { InitialCanvasImportMedia } from "@/components/canvas/canvas-import-media-seeder";
import { TldrawCanvas } from "@/components/canvas/tldraw-canvas";
import { LoadingScreen } from "@/components/loading-screen";
import { Button } from "@/components/ui/button";
import { useBrandBrief } from "@/hooks/use-brand-brief";
import { useProject, useUpdateProject } from "@/hooks/use-projects";
import { api } from "@/lib/api";
import {
  buildBrandContextForAgent,
  getBrandBindingStatus,
  isReadyBrandBrief,
  shouldRedirectToBrandSetup,
} from "@/lib/brand-brief";
import { shouldSuppressCanvasEmptyStateForImport } from "@/lib/canvas-empty-state";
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
  const { data: project, isLoading, error } = useProject(id || "");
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

  // Save canvas data (document + session)
  const handleSave = useCallback(
    async (data: { document: unknown; session: unknown }) => {
      await updateProjectAsync({
        id: id || "",
        data: { canvasData: data },
      });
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

  if (isLoading || shouldRedirect) {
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
      onSave={handleSave}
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
