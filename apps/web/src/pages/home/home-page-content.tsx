import { useSaveBrandBrief } from "@/hooks/use-brand-brief";
import { useCreateProject, useProjects } from "@/hooks/use-projects";
import { createDraftBrandBrief } from "@/lib/brand-brief";
import { type GenerationParams, createPendingGenerationDraft } from "@/lib/generation-params";
import {
  type HomeCreativeRecipe,
  buildCreativeRecipeGenerationParams,
} from "@/lib/home-creative-recipes";
import {
  createGenerationParamsFromMarketingIntent,
  parseMarketingLaunchIntent,
} from "@/lib/marketing-launch-intent";
import { ROUTES, getBrandSetupRoute, getCanvasRoute } from "@/lib/routes";
import { useAIStore } from "@/stores/use-ai-store";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { useLocation, useNavigate } from "react-router-dom";
import { toast } from "sonner";
import { CreativeRecipesSection } from "./creative-recipes-section";
import { HomePromptPanel } from "./home-prompt-panel";
import { RecentProjectsSection } from "./recent-projects-section";

interface HomePageContentProps {
  isAuthenticated: boolean;
}

interface HomeReferenceFile {
  file: File;
  previewUrl: string;
}

const HOME_REFERENCE_IMAGE_TYPES = [
  "image/png",
  "image/jpeg",
  "image/jpg",
  "image/webp",
  "image/gif",
];

export function HomePageContent({ isAuthenticated }: HomePageContentProps) {
  const navigate = useNavigate();
  const location = useLocation();
  const { data: projectsData, isLoading: isLoadingProjects } = useProjects(1, 10, {
    enabled: isAuthenticated,
  });
  const createProject = useCreateProject();
  const saveBrandBrief = useSaveBrandBrief();
  const { t } = useTranslation(["projects", "homeCreativeRecipes"]);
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
  const [referenceFile, setReferenceFile] = useState<HomeReferenceFile | null>(null);
  const referenceInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (!marketingIntent || consumedMarketingIntent.current) {
      return;
    }

    if (marketingIntent.prompt) {
      setCurrentPrompt(marketingIntent.prompt);
    }
    setGenerationParams(createGenerationParamsFromMarketingIntent(marketingIntent));
    if (!isAuthenticated) {
      return;
    }

    consumedMarketingIntent.current = true;
    navigate(ROUTES.HOME, { replace: true });
  }, [isAuthenticated, marketingIntent, navigate, setCurrentPrompt]);

  const requireLogin = () => {
    navigate(ROUTES.LOGIN, { state: { from: location } });
  };

  useEffect(() => {
    return () => {
      if (referenceFile) {
        URL.revokeObjectURL(referenceFile.previewUrl);
      }
    };
  }, [referenceFile]);

  const clearReferenceFile = useCallback(() => {
    setReferenceFile(null);
  }, []);

  const acceptReferenceFile = useCallback(
    (file: File) => {
      if (!HOME_REFERENCE_IMAGE_TYPES.includes(file.type)) {
        toast.error(t("home.referenceUpload.unsupported"));
        return;
      }
      setReferenceFile({
        file,
        previewUrl: URL.createObjectURL(file),
      });
    },
    [t],
  );

  const openReferencePicker = useCallback(() => {
    referenceInputRef.current?.click();
  }, []);

  const createProjectFromDraft = async (
    prompt: string,
    params: GenerationParams,
    recipe: HomeCreativeRecipe | null,
    reference: HomeReferenceFile | null,
  ) => {
    const recipeInput = recipe
      ? {
          recipeId: recipe.id,
          inputKind: recipe.inputKind,
        }
      : undefined;
    const draft = createPendingGenerationDraft(prompt, params, {
      recipe: recipeInput,
      referenceFile: reference?.file ?? null,
    });
    if (!draft.prompt) return;
    if (!isAuthenticated) {
      requireLogin();
      return;
    }

    try {
      const project = await createProject.mutateAsync({
        name: draft.prompt.slice(0, 50) || t("home.untitled"),
        description: draft.prompt,
        isPublic: false,
      });
      setPendingGenerationDraft(draft);
      setCurrentPrompt("");
      setSelectedRecipe(null);
      clearReferenceFile();
      navigate(getCanvasRoute(project.id));
    } catch {
      // Error is handled by the mutation
    }
  };

  const handleQuickCreate = async () => {
    if (selectedRecipe?.inputKind === "image-required" && !referenceFile) {
      openReferencePicker();
      return;
    }
    await createProjectFromDraft(currentPrompt, generationParams, selectedRecipe, referenceFile);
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

    if (recipe.inputKind === "image-required") {
      openReferencePicker();
      return;
    }
    clearReferenceFile();
  };

  const handleCreateBlank = async () => {
    if (!isAuthenticated) {
      requireLogin();
      return;
    }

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

  const handleCreateBrandCanvas = async () => {
    if (!isAuthenticated) {
      requireLogin();
      return;
    }

    try {
      const project = await createProject.mutateAsync({
        name: t("home.untitledBrandCanvas"),
        isPublic: false,
      });
      await saveBrandBrief.mutateAsync({
        projectId: project.id,
        brief: createDraftBrandBrief(project.id),
      });
      navigate(getBrandSetupRoute(project.id));
    } catch {
      toast.error(t("home.createBrandCanvasFailed"));
    }
  };

  const recentProjects = projectsData?.projects || [];
  const isCreatingProject = createProject.isPending || saveBrandBrief.isPending;

  return (
    <>
      <input
        ref={referenceInputRef}
        type="file"
        accept={HOME_REFERENCE_IMAGE_TYPES.join(",")}
        className="hidden"
        onChange={(event) => {
          const file = event.currentTarget.files?.[0];
          event.currentTarget.value = "";
          if (file) {
            acceptReferenceFile(file);
          }
        }}
      />
      <HomePromptPanel
        currentPrompt={currentPrompt}
        setCurrentPrompt={handlePromptChange}
        generationParams={generationParams}
        setGenerationParams={setGenerationParams}
        isCreating={isCreatingProject}
        onCreate={handleQuickCreate}
        referenceFile={referenceFile}
        requiresReference={selectedRecipe?.inputKind === "image-required"}
        onPickReferenceFile={openReferencePicker}
        onReferenceFileDrop={acceptReferenceFile}
        onClearReferenceFile={clearReferenceFile}
      />

      <CreativeRecipesSection
        selectedRecipeId={selectedRecipe?.id ?? null}
        onSelectRecipe={handleSelectRecipe}
      />

      {isAuthenticated && (
        <RecentProjectsSection
          isLoadingProjects={isLoadingProjects}
          recentProjects={recentProjects}
          onCreateBlank={handleCreateBlank}
          onCreateBrandCanvas={handleCreateBrandCanvas}
          isCreatingProject={isCreatingProject}
          isAuthenticated={isAuthenticated}
        />
      )}
    </>
  );
}
