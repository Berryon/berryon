import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { useLocation, useNavigate } from "react-router";
import { toast } from "sonner";
import { MAX_VISIBLE_REFERENCE_STACK_ITEMS } from "@/components/canvas/reference-image-stack";
import { useCreateProject, useProjects } from "@/hooks/use-projects";
import { ensureAppGenerationClearance } from "@/lib/generation-command-headers";
import { createPendingGenerationDraft, type GenerationParams } from "@/lib/generation-params";
import {
  buildCreativeRecipeGenerationParams,
  type HomeCreativeRecipe,
} from "@/lib/home-creative-recipes";
import {
  createGenerationParamsFromMarketingIntent,
  parseMarketingLaunchIntent,
} from "@/lib/marketing-launch-intent";
import { savePendingGenerationDraft } from "@/lib/pending-generation-draft-storage";
import { createProjectDescriptionPreview } from "@/lib/project-fields";
import { getCanvasRoute, ROUTES } from "@/lib/routes";
import { useAIStore } from "@/stores/use-ai-store";
import { CreativeRecipesSection } from "./creative-recipes-section";
import { Gpt25LaunchCard } from "./gpt25-launch-card";
import { HomePromptPanel } from "./home-prompt-panel";
import { isHomePromptDimensionsInvalid } from "./home-prompt-panel-utils";
import { uploadHomeReferenceFile } from "./home-reference-upload";
import { RecentProjectsSection } from "./recent-projects-section";

interface HomePageContentProps {
  isAuthenticated: boolean;
}

interface HomeReferenceFile {
  id: string;
  file?: File;
  previewUrl: string;
  uploadedUrl?: string;
  status: "uploading" | "ready" | "failed";
}

const MAX_HOME_REFERENCE_FILES = MAX_VISIBLE_REFERENCE_STACK_ITEMS;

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
  const { data: projectsData } = useProjects(1, 10, {
    enabled: isAuthenticated,
  });
  const createProject = useCreateProject();
  const submittingRef = useRef(false);
  const [isPreparing, setIsPreparing] = useState(false);
  const pendingProjectRef = useRef<string | null>(null);
  const { t } = useTranslation(["projects", "homeCreativeRecipes"]);
  const { currentPrompt, setCurrentPrompt } = useAIStore();
  const marketingIntent = useMemo(() => {
    const params = new URLSearchParams(location.search);
    return parseMarketingLaunchIntent(params.get("intent"));
  }, [location.search]);
  const consumedMarketingIntent = useRef(false);
  const [generationParams, setGenerationParams] = useState<GenerationParams>(() =>
    createGenerationParamsFromMarketingIntent(marketingIntent),
  );
  const [selectedRecipe, setSelectedRecipe] = useState<HomeCreativeRecipe | null>(null);
  const [referenceFiles, setReferenceFiles] = useState<HomeReferenceFile[]>([]);
  const referenceFilesRef = useRef<HomeReferenceFile[]>([]);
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
    referenceFilesRef.current = referenceFiles;
  }, [referenceFiles]);

  useEffect(() => {
    return () => {
      for (const reference of referenceFilesRef.current) {
        URL.revokeObjectURL(reference.previewUrl);
      }
    };
  }, []);

  const clearReferenceFiles = useCallback(() => {
    for (const reference of referenceFiles) {
      URL.revokeObjectURL(reference.previewUrl);
    }
    setReferenceFiles([]);
  }, [referenceFiles]);

  const removeReferenceFile = useCallback(
    (id: string) => {
      const reference = referenceFiles.find((item) => item.id === id);
      if (reference) {
        URL.revokeObjectURL(reference.previewUrl);
      }
      setReferenceFiles((prev) => prev.filter((item) => item.id !== id));
    },
    [referenceFiles],
  );

  const acceptReferenceFiles = useCallback(
    (files: File[]) => {
      if (!isAuthenticated) {
        navigate(ROUTES.LOGIN, { state: { from: location } });
        return;
      }

      const imageFiles = files.filter((file) => HOME_REFERENCE_IMAGE_TYPES.includes(file.type));
      if (imageFiles.length !== files.length) {
        toast.error(t("home.referenceUpload.unsupported"));
      }
      if (imageFiles.length === 0) return;

      const availableSlots = Math.max(0, MAX_HOME_REFERENCE_FILES - referenceFiles.length);
      if (availableSlots <= 0) {
        toast.info(t("home.referenceUpload.limit", { count: MAX_HOME_REFERENCE_FILES }));
        return;
      }

      const acceptedFiles = imageFiles.slice(0, availableSlots);
      if (imageFiles.length > acceptedFiles.length) {
        toast.info(t("home.referenceUpload.limit", { count: MAX_HOME_REFERENCE_FILES }));
      }

      const nextReferences = acceptedFiles.map((file, index) => ({
        id: `home-ref-${Date.now()}-${index}-${Math.random().toString(36).slice(2, 6)}`,
        file,
        previewUrl: URL.createObjectURL(file),
        status: "uploading" as const,
      }));

      setReferenceFiles((prev) => [...prev, ...nextReferences]);

      for (const reference of nextReferences) {
        void uploadHomeReferenceFile(reference.file)
          .then((uploaded) => {
            setReferenceFiles((prev) =>
              prev.map((item) =>
                item.id === reference.id
                  ? {
                      ...item,
                      file: undefined,
                      uploadedUrl: uploaded.r2Url,
                      status: "ready",
                    }
                  : item,
              ),
            );
            URL.revokeObjectURL(reference.previewUrl);
          })
          .catch((error) => {
            setReferenceFiles((prev) =>
              prev.map((item) => (item.id === reference.id ? { ...item, status: "failed" } : item)),
            );
            toast.error(error instanceof Error ? error.message : t("home.referenceUpload.failed"));
          });
      }
    },
    [isAuthenticated, location, navigate, referenceFiles.length, t],
  );

  const openReferencePicker = useCallback(() => {
    referenceInputRef.current?.click();
  }, []);

  const createProjectFromDraft = async (
    prompt: string,
    params: GenerationParams,
    recipe: HomeCreativeRecipe | null,
    references: HomeReferenceFile[],
  ) => {
    if (submittingRef.current) return;
    if (
      params.mediaMode === "image" &&
      isHomePromptDimensionsInvalid({
        supportsCustomDimensions: params.currentModel.supportsCustomDimensions === true,
        aspectRatio: params.aspectRatio,
        width: params.width,
        height: params.height,
      })
    )
      return;
    const recipeInput = recipe
      ? {
          recipeId: recipe.id,
          inputKind: recipe.inputKind,
        }
      : undefined;
    if (references.some((reference) => reference.status === "uploading")) {
      toast.info(t("home.referenceUpload.uploading"));
      return;
    }
    const referenceImages = references
      .map((reference) => reference.uploadedUrl)
      .filter((url): url is string => Boolean(url));
    if (references.length > 0 && referenceImages.length !== references.length) {
      toast.error(t("home.referenceUpload.failed"));
      return;
    }
    const draft = createPendingGenerationDraft(prompt, params, {
      recipe: recipeInput,
      referenceImages,
    });
    if (!draft.prompt) return;
    if (!isAuthenticated) {
      requireLogin();
      return;
    }

    submittingRef.current = true;
    setIsPreparing(true);
    try {
      await ensureAppGenerationClearance();
      const project = pendingProjectRef.current
        ? { id: pendingProjectRef.current }
        : await createProject.mutateAsync({
            name: draft.prompt.slice(0, 50) || t("home.untitled"),
            description: createProjectDescriptionPreview(draft.prompt),
            isPublic: false,
          });
      pendingProjectRef.current = project.id;
      if (!savePendingGenerationDraft(project.id, draft)) {
        throw new Error(t("home.draftSaveFailed"));
      }
      setCurrentPrompt("");
      setSelectedRecipe(null);
      clearReferenceFiles();
      navigate(getCanvasRoute(project.id));
    } catch (error) {
      toast.error(error instanceof Error ? error.message : t("home.createCanvasFailed"));
    } finally {
      submittingRef.current = false;
      setIsPreparing(false);
    }
  };

  const handleQuickCreate = async () => {
    if (selectedRecipe?.inputKind === "image-required" && referenceFiles.length === 0) {
      openReferencePicker();
      return;
    }
    await createProjectFromDraft(currentPrompt, generationParams, selectedRecipe, referenceFiles);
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
    clearReferenceFiles();
  };

  const recentProjects = projectsData?.projects || [];
  const isCreatingProject = isPreparing || createProject.isPending;
  const shouldShowRecentProjects = isAuthenticated && recentProjects.length > 0;

  return (
    <>
      <input
        ref={referenceInputRef}
        type="file"
        accept={HOME_REFERENCE_IMAGE_TYPES.join(",")}
        multiple
        className="hidden"
        onChange={(event) => {
          const files = Array.from(event.currentTarget.files ?? []);
          event.currentTarget.value = "";
          if (files.length > 0) {
            acceptReferenceFiles(files);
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
        referenceFiles={referenceFiles}
        requiresReference={selectedRecipe?.inputKind === "image-required"}
        onPickReferenceFile={openReferencePicker}
        onReferenceFilesDrop={acceptReferenceFiles}
        onRemoveReferenceFile={removeReferenceFile}
      />
      <Gpt25LaunchCard />
      <CreativeRecipesSection
        selectedRecipeId={selectedRecipe?.id ?? null}
        onSelectRecipe={handleSelectRecipe}
      />

      {shouldShowRecentProjects && <RecentProjectsSection recentProjects={recentProjects} />}
    </>
  );
}
