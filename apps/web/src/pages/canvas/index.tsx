import { TldrawCanvas } from "@/components/canvas/tldraw-canvas";
import { Button } from "@/components/ui/button";
import { useProject, useUpdateProject } from "@/hooks/use-projects";
import { getProjectOnboardingStatus, setProjectOnboardingStatus } from "@/lib/project-onboarding";
import { ROUTES } from "@/lib/routes";
import { ArrowLeft } from "@phosphor-icons/react";
import { useCallback, useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import { Link, useParams, useSearchParams } from "react-router-dom";

export function CanvasPage() {
  const { t } = useTranslation("canvas");
  const { id } = useParams<{ id: string }>();
  const [searchParams, setSearchParams] = useSearchParams();
  const { data: project, isLoading, error } = useProject(id || "");
  const updateProject = useUpdateProject();
  const onboardingFromQuery = searchParams.get("onboarding") === "1";
  const [shouldShowOnboarding, setShouldShowOnboarding] = useState(
    onboardingFromQuery || getProjectOnboardingStatus() === "in_progress",
  );

  useEffect(() => {
    if (onboardingFromQuery) {
      setProjectOnboardingStatus("in_progress");
      setShouldShowOnboarding(true);
    }
  }, [onboardingFromQuery]);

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
    [updateProject],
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
      isSaving={updateProject.isPending}
      showOnboarding={shouldShowOnboarding}
    />
  );
}
