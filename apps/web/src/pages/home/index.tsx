import { useCreateProject, useProjects } from "@/hooks/use-projects";
import { getCanvasRoute } from "@/lib/routes";
import { useAIStore } from "@/stores/use-ai-store";
import { useTranslation } from "react-i18next";
import { useNavigate } from "react-router-dom";
import { HomePromptPanel } from "./home-prompt-panel";
import { RecentProjectsSection } from "./recent-projects-section";

export function HomePage() {
  const navigate = useNavigate();
  const { data: projectsData, isLoading: isLoadingProjects } = useProjects(1, 10);
  const createProject = useCreateProject();
  const { t } = useTranslation("projects");
  const { currentPrompt, setCurrentPrompt } = useAIStore();

  const handleQuickCreate = async () => {
    if (!currentPrompt.trim()) return;
    try {
      const project = await createProject.mutateAsync({
        name: currentPrompt.slice(0, 50) || t("home.untitled"),
        description: currentPrompt,
        isPublic: false,
      });
      // Keep the store prompt so the canvas can pass it to chat panel on mount
      navigate(getCanvasRoute(project.id));
    } catch {
      // Error is handled by the mutation
    }
  };

  const handleCreateBlank = async () => {
    try {
      const project = await createProject.mutateAsync({
        name: t("home.untitled"),
        isPublic: false,
      });
      navigate(getCanvasRoute(project.id));
    } catch {
      // Error is handled by the mutation
    }
  };

  const recentProjects = projectsData?.projects || [];

  return (
    <div className="flex-1 overflow-auto">
      <div className="mx-auto w-full max-w-6xl px-5 py-8 sm:px-6">
        <HomePromptPanel
          currentPrompt={currentPrompt}
          setCurrentPrompt={setCurrentPrompt}
          isCreating={createProject.isPending}
          onCreate={handleQuickCreate}
        />

        <RecentProjectsSection
          isLoadingProjects={isLoadingProjects}
          recentProjects={recentProjects}
          onCreateBlank={handleCreateBlank}
        />
      </div>
    </div>
  );
}
