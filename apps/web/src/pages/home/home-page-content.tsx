import type { AgentSkillCatalogEntry } from "@repo/shared";
import { useCallback, useEffect, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { useLocation, useNavigate } from "react-router";
import { toast } from "sonner";
import { MAX_VISIBLE_REFERENCE_STACK_ITEMS } from "@/components/canvas/reference-image-stack";
import { Button } from "@/components/ui/button";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { useCreateProject } from "@/hooks/use-projects";
import { assertSkillSubmission } from "@/lib/agent/skill-submission";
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
import { useHomeSkillQuote } from "./home-skill-quote";
import { homeSkills } from "./home-skills";
import { HomeSkillsSection } from "./home-skills-section";
import { SkillCatalog, useHomeCatalog } from "./skill-catalog";
import {
  cleanTaskBindings,
  selectTaskFields,
  type TaskFields,
  taskBindings,
  taskIssues,
  taskText,
} from "./skill-task-draft";
import { SkillTaskFields } from "./skill-task-fields";

interface HomePageContentProps {
  isAuthenticated: boolean;
  isSessionPending?: boolean;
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
}: HomePageContentProps) {
  const navigate = useNavigate();
  const location = useLocation();
  const catalog = useHomeCatalog(isAuthenticated);
  const submissionId = useRef<string | null>(null);
  const createProject = useCreateProject();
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
  const [fields, setFields] = useState<TaskFields | null>(() =>
    launch.fresh ? null : (initialDraft?.taskFields ?? null),
  );
  const active =
    isAuthenticated && fields?.skillId === selectedSkill?.skillId
      ? catalog.data?.find((skill) => skill.id === selectedSkill?.skillId)
      : undefined;
  const bindings = active && fields ? taskBindings(active, fields, referenceFiles) : {};
  const roleBindings = active ? cleanTaskBindings(bindings) : undefined;
  const locale = i18n.resolvedLanguage === "zh-CN" ? "zh-CN" : "en";
  const brief = active
    ? taskText(active, locale, bindings, currentPrompt, fields?.phrases)
    : currentPrompt;
  const editedTemplate = Object.keys(fields?.phrases ?? {}).some((key) =>
    key.startsWith(`${locale}-`),
  );
  const direction = editedTemplate ? brief.trim() : currentPrompt.trim();
  const quote = useHomeSkillQuote(active, roleBindings ?? {}, direction);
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
      taskFields: fields ?? undefined,
      referenceTypes: Object.fromEntries(
        referenceFiles.flatMap((ref) =>
          ref.uploadedUrl && ref.mediaType ? [[ref.uploadedUrl, ref.mediaType]] : [],
        ),
      ),
      referenceImages: referenceFiles.flatMap((reference) =>
        reference.uploadedUrl ? [reference.uploadedUrl] : [],
      ),
    });
  }, [currentPrompt, selectedSkill, referenceFiles, launch.launchIntent, fields]);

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
    const selectedImages = active?.inputs
      .filter((role) => role.kind === "image")
      .flatMap((role) =>
        (bindings[role.key] ?? []).map((value) =>
          typeof value === "string" ? value : value.resource,
        ),
      );
    const draft = createPendingGenerationDraft(brief, params, {
      referenceImages: selectedImages ?? referenceImages,
    });
    draft.mode = "agent";
    if (skill) draft.skill = skill;
    if (!draft.prompt && !skill && referenceImages.length === 0) return;
    if (!isAuthenticated) {
      if (isSessionPending) return;
      requireLogin();
      return;
    }

    submittingRef.current = true;
    setIsPreparing(true);
    try {
      if (fields && skill && fields.version !== active?.version)
        throw new Error(t("home.catalog.changed"));
      if (skill)
        await assertSkillSubmission(
          skill.skillId,
          prompt,
          draft.referenceImages ?? [],
          active ? bindings : undefined,
          active?.version,
        );
      if (active && active.category !== "style" && direction.length > 4000)
        throw new Error(t("home.catalog.notesLimit"));
      const quoteToken = quote.token();
      if (quote.required && !quoteToken) throw new Error(t("home.catalog.refreshQuote"));
      submissionId.current ??= crypto.randomUUID();
      draft.homeSubmission = {
        clientSubmissionId: submissionId.current,
        catalogVersion: active?.version,
        roleBindings,
        direction: active && active.category !== "style" ? direction : undefined,
        quoteToken,
      };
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
      setFields(null);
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
    await createProjectFromDraft(currentPrompt, generationParams, selectedSkill, referenceFiles);
  };

  const handleSelectSkill = (skill: { skillId: string; title: string }) => {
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

  function handleUseSkill(skill: AgentSkillCatalogEntry, title: string) {
    setFields((previous) => selectTaskFields(skill, locale, previous));
    setSelectedSkill({ skillId: skill.id, title });
    requestAnimationFrame(() => {
      const input =
        document.querySelector<HTMLElement>("[data-missing=true]") ??
        document.querySelector<HTMLElement>("[data-home-prompt-input]");
      input?.scrollIntoView({ block: "center" });
      input?.focus({ preventScroll: true });
    });
  }
  const isCreatingProject = isPreparing || createProject.isPending;

  let quoteMessage: string | undefined;
  if (quote.changed || (active && fields?.version !== active.version))
    quoteMessage = t("home.catalog.changed");
  else if (quote.loading) quoteMessage = t("home.catalog.quoting");
  else if (quote.error) quoteMessage = t("home.catalog.quoteFailed");
  else if (quote.expired) quoteMessage = t("home.catalog.quoteExpired");
  else if (quote.quote && !quote.quote.eligible) quoteMessage = t("home.catalog.planRequired");
  else if (quote.quote && quote.quote.availableCredits < quote.quote.total)
    quoteMessage = t("home.catalog.lowBalance", { count: quote.quote.availableCredits });
  else if (quote.quote)
    quoteMessage = t("home.catalog.expiresAt", {
      time: new Date(quote.quote.expiresAt).toLocaleTimeString(locale, {
        hour: "numeric",
        minute: "2-digit",
      }),
    });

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
        onSkillChange={(skill) => {
          setSelectedSkill(skill);
          if (!skill) setFields(null);
        }}
        taskValid={
          fields && isAuthenticated
            ? Boolean(
                active &&
                  fields.version === active.version &&
                  !taskIssues(active, bindings).length &&
                  (!quote.required || quote.ready),
              )
            : undefined
        }
        taskFields={
          active &&
          fields && (
            <SkillTaskFields
              skill={active}
              locale={locale}
              fields={fields}
              bindings={bindings}
              refs={referenceFiles}
              onPhraseChange={(key, text) =>
                setFields({ ...fields, phrases: { ...fields.phrases, [key]: text } })
              }
              onPick={openReferencePicker}
              onChange={(key, values) =>
                setFields({ ...fields, values: { ...fields.values, [key]: values } })
              }
            />
          )
        }
        estimate={
          quote.required && direction.length > 4000
            ? t("home.catalog.notesLimit")
            : quote.valid && (
                <span
                  className="inline-flex flex-wrap items-center justify-end gap-2"
                  role="status"
                >
                  {quote.quote && (
                    <strong>{t("home.catalog.credits", { count: quote.quote.total })}</strong>
                  )}
                  {quoteMessage}
                  <Button
                    size="sm"
                    variant="ghost"
                    disabled={quote.loading}
                    onClick={() => {
                      if (quote.changed) void catalog.refetch();
                      else quote.refresh();
                    }}
                  >
                    {t("home.catalog.refreshQuote")}
                  </Button>
                </span>
              )
        }
        isCreating={isCreatingProject}
        onCreate={handleQuickCreate}
        referenceFiles={referenceFiles}
        onPickReferenceFile={openReferencePicker}
        onReferenceFilesDrop={acceptReferenceFiles}
        onRemoveReferenceFile={removeReferenceFile}
      />
      {isAuthenticated ? (
        <SkillCatalog
          catalog={catalog}
          selected={selectedSkill?.skillId}
          quotedSkillId={active?.id}
          quotedCredits={quote.quote?.total}
          locale={locale}
          onUse={handleUseSkill}
        />
      ) : (
        <Tabs defaultValue="skills" className="mt-3">
          <TabsList aria-label={t("home.tabs.label")}>
            <TabsTrigger value="skills">{t("home.tabs.skills")}</TabsTrigger>
            <TabsTrigger value="showcase">{t("home.tabs.showcase")}</TabsTrigger>
          </TabsList>
          <TabsContent value="skills" className="mt-3">
            <HomeSkillsSection
              selectedSkillId={selectedSkill?.skillId ?? null}
              onSelect={handleSelectSkill}
            />
          </TabsContent>
          <TabsContent value="showcase" className="mt-3">
            <ExploreFeedSection className="mt-0" />
          </TabsContent>
        </Tabs>
      )}
    </>
  );
}
