import { useCreateProject, useProjects } from "@/hooks/use-projects";
import { type GenerationParams, createPendingGenerationDraft } from "@/lib/generation-params";
import {
  createGenerationParamsFromMarketingIntent,
  parseMarketingLaunchIntent,
} from "@/lib/marketing-launch-intent";
import { ROUTES, getCanvasRoute } from "@/lib/routes";
import { useAIStore } from "@/stores/use-ai-store";
import { useEffect, useMemo, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { useLocation, useNavigate } from "react-router-dom";
import { HomePromptPanel } from "./home-prompt-panel";
import { RecentProjectsSection } from "./recent-projects-section";

export function HomePage() {
  const navigate = useNavigate();
  const location = useLocation();
  const { data: projectsData, isLoading: isLoadingProjects } = useProjects(1, 10);
  const createProject = useCreateProject();
  const { t } = useTranslation("projects");
  const { currentPrompt, setCurrentPrompt, setPendingGenerationDraft } = useAIStore();
  const marketingIntent = useMemo(() => {
    const params = new URLSearchParams(location.search);
    return parseMarketingLaunchIntent(params.get("intent"));
  }, [location.search]);
  const consumedMarketingIntent = useRef(false);
  const [generationParams, setGenerationParams] = useState<GenerationParams>(() =>
    createGenerationParamsFromMarketingIntent(marketingIntent),
  );

  useEffect(() => {
    if (!marketingIntent || consumedMarketingIntent.current) {
      return;
    }

    consumedMarketingIntent.current = true;
    if (marketingIntent.prompt) {
      setCurrentPrompt(marketingIntent.prompt);
    }
    setGenerationParams(createGenerationParamsFromMarketingIntent(marketingIntent));
    navigate(ROUTES.HOME, { replace: true });
  }, [marketingIntent, navigate, setCurrentPrompt]);

  const handleQuickCreate = async () => {
    const draft = createPendingGenerationDraft(currentPrompt, generationParams);
    if (!draft.prompt) return;

    try {
      const project = await createProject.mutateAsync({
        name: draft.prompt.slice(0, 50) || t("home.untitled"),
        description: draft.prompt,
        isPublic: false,
      });
      setPendingGenerationDraft(draft);
      setCurrentPrompt("");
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
          generationParams={generationParams}
          setGenerationParams={setGenerationParams}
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
