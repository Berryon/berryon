import { useCreateProject, useProjects } from "@/hooks/use-projects";
import { type GenerationParams, createPendingGenerationDraft } from "@/lib/generation-params";
import {
  type HomeCreativeRecipe,
  buildCreativeRecipeGenerationParams,
} from "@/lib/home-creative-recipes";
import {
  createGenerationParamsFromMarketingIntent,
  parseMarketingLaunchIntent,
} from "@/lib/marketing-launch-intent";
import { ROUTES, getCanvasRoute } from "@/lib/routes";
import { useAIStore } from "@/stores/use-ai-store";
import { useEffect, useMemo, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { useLocation, useNavigate } from "react-router-dom";
import { CreativeRecipesSection } from "./creative-recipes-section";
import { HomePromptPanel } from "./home-prompt-panel";
import { RecentProjectsSection } from "./recent-projects-section";

export function HomePageContent() {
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
  const [selectedRecipe, setSelectedRecipe] = useState<HomeCreativeRecipe | null>(null);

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

  const createProjectFromDraft = async (
    prompt: string,
    params: GenerationParams,
    recipe: HomeCreativeRecipe | null,
  ) => {
    const recipeInput = recipe
      ? {
          recipeId: recipe.id,
          inputKind: recipe.inputKind,
        }
      : undefined;
    const draft = createPendingGenerationDraft(prompt, params, recipeInput);
    if (!draft.prompt) return;

    try {
      const project = await createProject.mutateAsync({
        name: draft.prompt.slice(0, 50) || t("home.untitled"),
        description: draft.prompt,
        isPublic: false,
      });
      setPendingGenerationDraft(draft);
      setCurrentPrompt("");
      setSelectedRecipe(null);
      navigate(getCanvasRoute(project.id));
    } catch {
      // Error is handled by the mutation
    }
  };

  const handleQuickCreate = async () => {
    await createProjectFromDraft(currentPrompt, generationParams, selectedRecipe);
  };

  const handlePromptChange = (value: string) => {
    setCurrentPrompt(value);
    setSelectedRecipe(null);
  };

  const handleSelectRecipe = (recipe: HomeCreativeRecipe) => {
    const prompt = t(recipe.promptKey);
    setSelectedRecipe(recipe);
    setCurrentPrompt(prompt);
    setGenerationParams(buildCreativeRecipeGenerationParams(recipe));
  };

  const handleStartRecipe = async (recipe: HomeCreativeRecipe) => {
    const prompt = t(recipe.promptKey);
    const params = buildCreativeRecipeGenerationParams(recipe);
    setSelectedRecipe(recipe);
    setCurrentPrompt(prompt);
    setGenerationParams(params);
    await createProjectFromDraft(prompt, params, recipe);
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
    <>
      <HomePromptPanel
        currentPrompt={currentPrompt}
        setCurrentPrompt={handlePromptChange}
        generationParams={generationParams}
        setGenerationParams={setGenerationParams}
        isCreating={createProject.isPending}
        onCreate={handleQuickCreate}
      />

      <CreativeRecipesSection
        selectedRecipeId={selectedRecipe?.id ?? null}
        isCreating={createProject.isPending}
        onSelectRecipe={handleSelectRecipe}
        onStartRecipe={handleStartRecipe}
      />

      <RecentProjectsSection
        isLoadingProjects={isLoadingProjects}
        recentProjects={recentProjects}
        onCreateBlank={handleCreateBlank}
      />
    </>
  );
}
