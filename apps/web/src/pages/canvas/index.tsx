import { TldrawCanvas } from "@/components/canvas/tldraw-canvas";
import { Button } from "@/components/ui/button";
import { useProject, useUpdateProject } from "@/hooks/use-projects";
import { getProjectOnboardingStatus, setProjectOnboardingStatus } from "@/lib/project-onboarding";
import { ROUTES } from "@/lib/routes";
import { ArrowLeft } from "@phosphor-icons/react";
import { useQueryClient } from "@tanstack/react-query";
import { useCallback, useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import { Link, useParams, useSearchParams } from "react-router-dom";
import { toast } from "sonner";

export function CanvasPage() {
  const { t } = useTranslation(["canvas", "common"]);
  const { id } = useParams<{ id: string }>();
  const [searchParams, setSearchParams] = useSearchParams();
  const queryClient = useQueryClient();
  const { data: project, isLoading, error } = useProject(id || "");
  const updateProject = useUpdateProject();
  const onboardingFromQuery = searchParams.get("onboarding") === "1";
  const rechargeSuccess = searchParams.get("recharge") === "success";
  const [shouldShowOnboarding, setShouldShowOnboarding] = useState(
    onboardingFromQuery || getProjectOnboardingStatus() === "in_progress",
  );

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
    />
  );
}
