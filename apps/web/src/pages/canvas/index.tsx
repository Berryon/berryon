import type { InitialCanvasImportMedia } from "@/components/canvas/canvas-import-media-seeder";
import { TldrawCanvas } from "@/components/canvas/tldraw-canvas";
import { Button } from "@/components/ui/button";
import { useBrandBrief } from "@/hooks/use-brand-brief";
import { useProject, useUpdateProject } from "@/hooks/use-projects";
import { api } from "@/lib/api";
import { buildBrandContextForAgent, isReadyBrandBrief } from "@/lib/brand-brief";
import { getProjectOnboardingStatus, setProjectOnboardingStatus } from "@/lib/project-onboarding";
import { ROUTES, getBrandSetupRoute } from "@/lib/routes";
import { ArrowLeft } from "@phosphor-icons/react";
import type { ApiResponse } from "@repo/shared";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useCallback, useEffect, useMemo, useState } from "react";
import { useTranslation } from "react-i18next";
import { Link, useNavigate, useParams, useSearchParams } from "react-router-dom";
import { toast } from "sonner";

type MarketingImportMediaResponse = {
  media: InitialCanvasImportMedia;
};

async function fetchMarketingImportMedia(taskId: string, mediaId: string) {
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
  const queryClient = useQueryClient();
  const { data: project, isLoading, error } = useProject(id || "");
  const { data: brandBriefData } = useBrandBrief(id);
  const updateProject = useUpdateProject();
  const onboardingFromQuery = searchParams.get("onboarding") === "1";
  const starterCaseId = searchParams.get("starterCase");
  const importMediaId = searchParams.get("importMedia");
  const marketingTaskId = searchParams.get("marketingTask");
  const rechargeSuccess = searchParams.get("recharge") === "success";
  const [shouldShowOnboarding, setShouldShowOnboarding] = useState(
    onboardingFromQuery || getProjectOnboardingStatus() === "in_progress",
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
    !!project && !!importMediaId && !!marketingTaskId && !projectImportMedia;
  const { data: marketingImportMedia } = useQuery({
    queryKey: ["marketing-tool-import-media", marketingTaskId, importMediaId],
    queryFn: () => fetchMarketingImportMedia(marketingTaskId ?? "", importMediaId ?? ""),
    enabled: shouldLoadMarketingImportMedia,
    retry: false,
    staleTime: Number.POSITIVE_INFINITY,
  });
  const initialImportMedia = projectImportMedia ?? marketingImportMedia ?? null;
  const shouldRedirectToBrandSetup =
    !!project && brandBriefData?.exists === true && !readyBrandBrief;

  useEffect(() => {
    if (onboardingFromQuery) {
      setProjectOnboardingStatus("in_progress");
      setShouldShowOnboarding(true);
    }
  }, [onboardingFromQuery]);

  // Handle recharge success redirect from Stripe
  useEffect(() => {
    if (!rechargeSuccess) return;
    toast.success(t("common:recharge.rechargeSuccess"));
    void queryClient.invalidateQueries({ queryKey: ["user", "me"] });
    const next = new URLSearchParams(searchParams);
    next.delete("recharge");
    setSearchParams(next, { replace: true });
  }, [rechargeSuccess, searchParams, setSearchParams, queryClient, t]);

  useEffect(() => {
    if (!onboardingFromQuery) return;
    const next = new URLSearchParams(searchParams);
    next.delete("onboarding");
    setSearchParams(next, { replace: true });
  }, [onboardingFromQuery, searchParams, setSearchParams]);

  const clearStarterCaseParam = useCallback(() => {
    if (!starterCaseId) return;
    const next = new URLSearchParams(searchParams);
    next.delete("starterCase");
    setSearchParams(next, { replace: true });
  }, [searchParams, setSearchParams, starterCaseId]);

  const clearImportMediaParam = useCallback(() => {
    if (!importMediaId) return;
    const next = new URLSearchParams(searchParams);
    next.delete("importMedia");
    next.delete("marketingTask");
    setSearchParams(next, { replace: true });
  }, [importMediaId, searchParams, setSearchParams]);

  useEffect(() => {
    if (!project || !shouldRedirectToBrandSetup) return;
    navigate(getBrandSetupRoute(project.id), { replace: true });
  }, [navigate, project, shouldRedirectToBrandSetup]);

  // Save canvas data (document + session)
  const handleSave = useCallback(
    async (data: { document: unknown; session: unknown }) => {
      await updateProject.mutateAsync({
        id: id || "",
        data: { canvasData: data },
      });
    },
    [id, updateProject],
  );

  // Rename project
  const handleRename = useCallback(
    (newName: string) => {
      updateProject.mutate(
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
    [id, updateProject, t],
  );

  if (isLoading) {
    return (
      <div className="flex h-screen items-center justify-center">
        <div className="text-muted-foreground">{t("page.loadingProject")}</div>
      </div>
    );
  }

  if (shouldRedirectToBrandSetup) {
    return (
      <div className="flex h-screen items-center justify-center">
        <div className="text-muted-foreground">{t("brandSetup.loading")}</div>
      </div>
    );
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
      projectId={project.id}
      projectName={project.name}
      canvasData={project.canvasData}
      onSave={handleSave}
      onRename={handleRename}
      isSaving={updateProject.isPending}
      showOnboarding={shouldShowOnboarding}
      starterCaseId={starterCaseId}
      onStarterCaseSeeded={clearStarterCaseParam}
      initialImportMedia={initialImportMedia}
      onInitialImportMediaHandled={clearImportMediaParam}
      brandBrief={readyBrandBrief}
      brandContext={brandContext}
    />
  );
}
