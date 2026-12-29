import { useQueryClient } from "@tanstack/react-query";
import { useCallback, useEffect, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { useLocation, useNavigate } from "react-router";
import { toast } from "sonner";
import { MAX_VISIBLE_REFERENCE_STACK_ITEMS } from "@/components/canvas/reference-image-stack";
import { ApiKeyNotice } from "@/components/settings/api-key-notice";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { env } from "@/env";
import { byokSettingsQuery, useApiKeyStatus } from "@/hooks/use-api-key-status";
import { useCreateProject } from "@/hooks/use-projects";
import { useSkillCatalog } from "@/hooks/use-skill-catalog";
import { getApiKeyReadiness, showApiKeyToast } from "@/lib/api-keys";
import { useDesktopAccount } from "@/lib/desktop-account";
import { createPendingGenerationDraft, type GenerationParams } from "@/lib/generation-params";
import { readHomeAgentDraft, resolveHomeLaunch, saveHomeAgentDraft } from "@/lib/home-agent-draft";
import { normalizeImageFile } from "@/lib/image-upload-file";
import { createGenerationParamsFromMarketingIntent } from "@/lib/marketing-launch-intent";
import { savePendingGenerationDraft } from "@/lib/pending-generation-draft-storage";
import { createProjectDescriptionPreview } from "@/lib/project-fields";
import { getDocumentLanguage } from "@/lib/public-locale";
import { getCanvasRoute, HOME_RESUME_QUERY, ROUTES } from "@/lib/routes";
import { useAIStore } from "@/stores/use-ai-store";
import { ExploreFeedSection } from "./explore-feed-section";
import { HomePromptPanel } from "./home-prompt-panel";
import { uploadHomeReferenceFile } from "./home-reference-upload";
import { homeSkills } from "./home-skills";
import { HomeSkillsSection } from "./home-skills-section";
import { SkillCatalog } from "./skill-catalog";

interface HomePageContentProps {
  isAuthenticated: boolean;
  isSessionPending?: boolean;
  selfHostMode?: boolean;
}

interface HomeReferenceFile {
  id: string;
  file?: File;
  mediaType?: string;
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

export function HomePageContent({
  isAuthenticated,
  isSessionPending = false,
  selfHostMode = env.VITE_SELF_HOST_MODE,
}: HomePageContentProps) {
  const navigate = useNavigate();
  const location = useLocation();
  const catalog = useSkillCatalog(isAuthenticated);
  const createProject = useCreateProject();
  const queryClient = useQueryClient();
  const desktopAccount = useDesktopAccount();
  const usesOwnKeys =
    !desktopAccount ||
    desktopAccount.aiSource === "byok" ||
    (desktopAccount.aiSource === null && !desktopAccount.required);
  const apiKeys = useApiKeyStatus(selfHostMode && isAuthenticated && usesOwnKeys);
  const submittingRef = useRef(false);
  const [isPreparing, setIsPreparing] = useState(false);
  const pendingProjectRef = useRef<string | null>(null);
  const { t, i18n } = useTranslation("projects");
  const [initialDraft] = useState(readHomeAgentDraft);
  const { currentPrompt, setCurrentPrompt } = useAIStore();
  const [launch] = useState(() =>
    resolveHomeLaunch(new URLSearchParams(location.search), initialDraft),
  );
  const [generationParams] = useState<GenerationParams>(() =>
    createGenerationParamsFromMarketingIntent(launch.generationIntent),
  );
  const [selectedSkill, setSelectedSkill] = useState(() => {
    if (!launch.fresh) return initialDraft?.skill ?? null;
    const style = homeSkills.find((item) => item.route === `/${launch.fresh?.toolSlug}`);
    const locale = getDocumentLanguage(location.pathname, i18n.resolvedLanguage ?? i18n.language);
    return style ? { skillId: style.route.slice(1), title: style.copy[locale][0] } : null;
  });
  const [referenceFiles, setReferenceFiles] = useState<HomeReferenceFile[]>(() =>
    launch.referenceImages.map((url, index) => ({
      id: `restored-${index}`,
      previewUrl: url,
      mediaType: initialDraft?.referenceTypes?.[url],
      uploadedUrl: url,
      status: "ready",
    })),
  );
  const locale = i18n.resolvedLanguage === "zh-CN" ? "zh-CN" : "en";
  const referenceFilesRef = useRef<HomeReferenceFile[]>([]);
  const referenceInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (launch.prompt !== undefined) setCurrentPrompt(launch.prompt);
  }, [launch.prompt, setCurrentPrompt]);

  useEffect(() => {
    saveHomeAgentDraft({
      launchIntent: launch.launchIntent,
      prompt: currentPrompt,
      skill: selectedSkill,
      referenceTypes: Object.fromEntries(
        referenceFiles.flatMap((ref) =>
          ref.uploadedUrl && ref.mediaType ? [[ref.uploadedUrl, ref.mediaType]] : [],
        ),
      ),
      referenceImages: referenceFiles.flatMap((reference) =>
        reference.uploadedUrl ? [reference.uploadedUrl] : [],
      ),
    });
  }, [currentPrompt, selectedSkill, referenceFiles, launch.launchIntent]);

  useEffect(() => {
    if (isSessionPending || !launch.generationIntent) return;
    const search = new URLSearchParams(location.search);
    if (!search.has("intent")) return;
    if (isAuthenticated) {
      search.delete("intent");
      search.delete(HOME_RESUME_QUERY);
    } else {
      if (search.get(HOME_RESUME_QUERY) === "1") return;
      search.set(HOME_RESUME_QUERY, "1");
    }
    navigate(
      { pathname: location.pathname, search: search.toString(), hash: location.hash },
      { replace: true },
    );
  }, [
    isAuthenticated,
    isSessionPending,
    launch.generationIntent,
    location.pathname,
    location.search,
    location.hash,
    navigate,
  ]);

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
    async (files: File[]) => {
      if (!isAuthenticated) {
        if (isSessionPending) return;
        navigate(ROUTES.LOGIN, { state: { from: location } });
        return;
      }

      let normalizedFiles: (File | null)[];
      try {
        normalizedFiles = await Promise.all(files.map(normalizeImageFile));
      } catch (error) {
        toast.error(error instanceof Error ? error.message : t("home.referenceUpload.failed"));
        return;
      }
      if (!referenceInputRef.current || submittingRef.current) return;
      const imageFiles = normalizedFiles.filter(
        (file): file is File => !!file && HOME_REFERENCE_IMAGE_TYPES.includes(file.type),
      );
      if (imageFiles.length !== files.length) {
        toast.error(t("home.referenceUpload.unsupported"));
      }
      if (imageFiles.length === 0) return;

      const availableSlots = Math.max(
        0,
        MAX_HOME_REFERENCE_FILES - referenceFilesRef.current.length,
      );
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
        mediaType: file.type,
        previewUrl: URL.createObjectURL(file),
        status: "uploading" as const,
      }));

      referenceFilesRef.current = [...referenceFilesRef.current, ...nextReferences];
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
    [isAuthenticated, isSessionPending, location, navigate, t],
  );

  const openReferencePicker = useCallback(() => {
    referenceInputRef.current?.click();
  }, []);

  const createProjectFromDraft = async (
    prompt: string,
    params: GenerationParams,
    skill: { skillId: string; title: string } | null,
    references: HomeReferenceFile[],
    action: "create" | "use-skill",
  ) => {
    if (submittingRef.current) return;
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
      referenceImages,
    });
    draft.mode = "agent";
    if (skill) {
      draft.skill = skill;
      if (action === "use-skill") draft.autoSubmit = false;
    }
    if (!draft.prompt && !skill && referenceImages.length === 0) return;
    if (!isAuthenticated) {
      if (isSessionPending) return;
      requireLogin();
      return;
    }

    submittingRef.current = true;
    setIsPreparing(true);
    try {
      if (selfHostMode && action === "create" && desktopAccount?.aiSource !== "cloud") {
        const settings = await queryClient.fetchQuery(byokSettingsQuery).catch(() => null);
        if (settings && !getApiKeyReadiness(settings.providers).chat) {
          showApiKeyToast(desktopAccount?.aiSource === null ? "source" : "chat");
          return;
        }
      }
      const project = pendingProjectRef.current
        ? { id: pendingProjectRef.current }
        : await createProject.mutateAsync({
            name: draft.prompt.slice(0, 50) || skill?.title || t("home.untitled"),
            description: createProjectDescriptionPreview(draft.prompt),
            isPublic: false,
          });
      pendingProjectRef.current = project.id;
      if (!savePendingGenerationDraft(project.id, draft)) {
        throw new Error(t("home.draftSaveFailed"));
      }
      setCurrentPrompt("");
      setSelectedSkill(null);
      saveHomeAgentDraft(null);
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
    await createProjectFromDraft(
      currentPrompt,
      generationParams,
      selectedSkill,
      referenceFiles,
      "create",
    );
  };

  const handleSelectSkill = (skill: { skillId: string; title: string }) => {
    if (isAuthenticated) {
      void createProjectFromDraft(
        currentPrompt,
        generationParams,
        skill,
        referenceFiles,
        "use-skill",
      );
      return;
    }
    setSelectedSkill(skill);
    requestAnimationFrame(() => {
      const input = document.querySelector<HTMLElement>("[data-home-prompt-input]");
      input?.scrollIntoView({
        block: "center",
        behavior: "instant",
      });
      input?.focus({ preventScroll: true });
    });
  };

  const isCreatingProject = isPreparing || createProject.isPending;
  const skillCards = (
    <HomeSkillsSection
      selectedSkillId={selectedSkill?.skillId ?? null}
      onSelect={handleSelectSkill}
    />
  );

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
        setCurrentPrompt={setCurrentPrompt}
        selectedSkill={selectedSkill}
        onSkillChange={setSelectedSkill}
        isCreating={isCreatingProject}
        onCreate={handleQuickCreate}
        referenceFiles={referenceFiles}
        onPickReferenceFile={openReferencePicker}
        onReferenceFilesDrop={acceptReferenceFiles}
        onRemoveReferenceFile={removeReferenceFile}
      />
      {apiKeys ? <ApiKeyNotice {...apiKeys} /> : null}
      {isAuthenticated ? (
        <SkillCatalog
          catalog={catalog}
          selected={selectedSkill?.skillId}
          locale={locale}
          onUse={(skill, title) => handleSelectSkill({ skillId: skill.id, title })}
        />
      ) : selfHostMode ? (
        <div className="mt-3">{skillCards}</div>
      ) : (
        <Tabs defaultValue="skills" className="mt-3">
          <TabsList aria-label={t("home.tabs.label")}>
            <TabsTrigger value="skills">{t("home.tabs.skills")}</TabsTrigger>
            <TabsTrigger value="showcase">{t("home.tabs.showcase")}</TabsTrigger>
          </TabsList>
          <TabsContent value="skills" className="mt-3">
            {skillCards}
          </TabsContent>
          <TabsContent value="showcase" className="mt-3">
            <ExploreFeedSection className="mt-0" />
          </TabsContent>
        </Tabs>
      )}
    </>
  );
}
