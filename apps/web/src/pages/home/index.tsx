import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { useCreateProject, useProjects } from "@/hooks/use-projects";
import { getProjectOnboardingStatus, setProjectOnboardingStatus } from "@/lib/project-onboarding";
import { getCanvasRoute } from "@/lib/routes";
import { useAIStore } from "@/stores/use-ai-store";
import { zodResolver } from "@hookform/resolvers/zod";
import { createProjectSchema } from "@repo/shared";
import { motion } from "framer-motion";
import { useRef, useState } from "react";
import { useForm } from "react-hook-form";
import { useTranslation } from "react-i18next";
import { useNavigate } from "react-router-dom";
import type { z } from "zod";
import { HomePromptPanel } from "./home-prompt-panel";
import { RecentProjectsSection } from "./recent-projects-section";

const fadeInUp = {
  initial: { opacity: 0, y: 20 },
  animate: { opacity: 1, y: 0 },
};

type CreateProjectFormData = z.infer<typeof createProjectSchema>;

export function HomePage() {
  const navigate = useNavigate();
  const [isCreateDialogOpen, setIsCreateDialogOpen] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [referenceFiles, setReferenceFiles] = useState<File[]>([]);
  const [onboardingStatus, setOnboardingState] = useState(() => getProjectOnboardingStatus());
  const { data: projectsData, isLoading: isLoadingProjects } = useProjects(1, 6);
  const createProject = useCreateProject();
  const { t, i18n } = useTranslation("projects");
  const {
    currentPrompt,
    setCurrentPrompt,
    mediaMode,
    setMediaMode,
    currentModel,
    setCurrentModel,
    currentVideoModel,
    setCurrentVideoModel,
    aspectRatio,
    setAspectRatio,
    imageSize,
    setImageSize,
    videoAspectRatio,
    setVideoAspectRatio,
    videoDuration,
    setVideoDuration,
  } = useAIStore();
  const language = i18n.resolvedLanguage === "zh-CN" ? "zh-CN" : "en";
  const heroLeadTitle =
    language === "zh-CN" ? "启动新的视觉方向" : "Start a new visual direction";
  const heroLeadDescription =
    language === "zh-CN"
      ? "先描述氛围、主体与输出方向，Berryon 会把它展开成可继续推进的项目画布。"
      : "Frame the mood, subject, and output. Berryon will turn it into a project-ready canvas.";
  const updatedLabel = language === "zh-CN" ? "更新于" : "Updated";
  const draftLabel = language === "zh-CN" ? "草稿" : "Draft";
  const canvasLabel = language === "zh-CN" ? "画布" : "Canvas";

  const form = useForm<CreateProjectFormData>({
    resolver: zodResolver(createProjectSchema),
    defaultValues: {
      name: "",
      description: "",
      isPublic: false,
    },
  });

  const onSubmit = async (data: CreateProjectFormData) => {
    try {
      const project = await createProject.mutateAsync(data);
      setIsCreateDialogOpen(false);
      form.reset();
      navigate(getCanvasRoute(project.id));
    } catch {
      // Error is handled by the mutation
    }
  };

  const handleQuickCreate = async () => {
    if (!currentPrompt.trim()) return;
    try {
      const project = await createProject.mutateAsync({
        name: currentPrompt.slice(0, 50) || t("home.untitledProject"),
        description: currentPrompt,
        isPublic: false,
      });
      // Keep the console state so the canvas can pick it up in a follow-up iteration.
      navigate(getCanvasRoute(project.id));
    } catch {
      // Error is handled by the mutation
    }
  };

  const recentProjects = projectsData?.projects || [];
  const shouldShowOnboardingStrip =
    !isLoadingProjects &&
    recentProjects.length === 0 &&
    onboardingStatus !== "completed" &&
    onboardingStatus !== "skipped";

  const handleStartOnboarding = async () => {
    try {
      setProjectOnboardingStatus("in_progress");
      setOnboardingState("in_progress");
      const project = await createProject.mutateAsync({
        name: t("home.onboarding.defaultProjectName"),
        description: "",
        isPublic: false,
      });
      navigate(`${getCanvasRoute(project.id)}?onboarding=1`);
    } catch {
      // Error is handled by the mutation
    }
  };

  const handleSkipOnboarding = () => {
    setProjectOnboardingStatus("skipped");
    setOnboardingState("skipped");
  };

  return (
    <div className="flex-1 overflow-auto">
      <div className="mx-auto w-full max-w-6xl px-5 py-10 sm:px-6">
        {shouldShowOnboardingStrip && (
          <motion.div
            variants={fadeInUp}
            initial="initial"
            animate="animate"
            transition={{ duration: 0.4 }}
            className="mb-6 flex flex-wrap items-center justify-between gap-3 border-b border-border/70 px-1 pb-4"
          >
            <div>
              <p className="text-sm font-medium">{t("home.onboarding.title")}</p>
              <p className="mt-1 text-xs text-muted-foreground">
                {t("home.onboarding.description")}
              </p>
            </div>
            <div className="flex items-center gap-2">
              <Button
                size="sm"
                onClick={handleStartOnboarding}
                disabled={createProject.isPending}
                className="h-9"
              >
                {t("home.onboarding.start")}
              </Button>
              <Button size="sm" variant="ghost" onClick={handleSkipOnboarding} className="h-9">
                {t("home.onboarding.skip")}
              </Button>
            </div>
          </motion.div>
        )}

        <HomePromptPanel
          language={language}
          title={t("home.title")}
          description={t("home.description")}
          heroLeadTitle={heroLeadTitle}
          heroLeadDescription={heroLeadDescription}
          currentPrompt={currentPrompt}
          setCurrentPrompt={setCurrentPrompt}
          mediaMode={mediaMode}
          setMediaMode={setMediaMode}
          currentModel={currentModel}
          setCurrentModel={setCurrentModel}
          currentVideoModel={currentVideoModel}
          setCurrentVideoModel={setCurrentVideoModel}
          aspectRatio={aspectRatio}
          setAspectRatio={setAspectRatio}
          imageSize={imageSize}
          setImageSize={setImageSize}
          videoAspectRatio={videoAspectRatio}
          setVideoAspectRatio={setVideoAspectRatio}
          videoDuration={videoDuration}
          setVideoDuration={setVideoDuration}
          referenceFiles={referenceFiles}
          fileInputRef={fileInputRef}
          setReferenceFiles={setReferenceFiles}
          isCreating={createProject.isPending}
          onCreate={handleQuickCreate}
          onCreateBlank={() => setIsCreateDialogOpen(true)}
        />

        <RecentProjectsSection
          language={language}
          title={t("home.recentProjects")}
          updatedLabel={updatedLabel}
          draftLabel={draftLabel}
          canvasLabel={canvasLabel}
          isLoadingProjects={isLoadingProjects}
          recentProjects={recentProjects}
          currentPrompt={currentPrompt}
          shouldShowOnboardingStrip={shouldShowOnboardingStrip}
          onCreate={handleQuickCreate}
          onCreateBlank={() => setIsCreateDialogOpen(true)}
          onStartOnboarding={handleStartOnboarding}
        />
      </div>

      {/* Create Project Dialog */}
      <Dialog open={isCreateDialogOpen} onOpenChange={setIsCreateDialogOpen}>
        <DialogContent>
          <form onSubmit={form.handleSubmit(onSubmit)}>
            <DialogHeader>
              <DialogTitle>{t("home.createDialogTitle")}</DialogTitle>
              <DialogDescription>{t("home.createDialogDescription")}</DialogDescription>
            </DialogHeader>
            <div className="grid gap-4 py-4">
              <div className="grid gap-2">
                <Label htmlFor="name">{t("page.nameLabel")}</Label>
                <Input
                  id="name"
                  placeholder={t("page.namePlaceholder")}
                  {...form.register("name")}
                />
                {form.formState.errors.name && (
                  <p className="text-sm text-destructive">{form.formState.errors.name.message}</p>
                )}
              </div>
              <div className="grid gap-2">
                <Label htmlFor="description">{t("page.descriptionLabel")}</Label>
                <Input
                  id="description"
                  placeholder={t("page.descriptionPlaceholder")}
                  {...form.register("description")}
                />
              </div>
            </div>
            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setIsCreateDialogOpen(false)}>
                {t("page.cancel")}
              </Button>
              <Button type="submit" disabled={createProject.isPending}>
                {createProject.isPending ? t("page.creating") : t("home.create")}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
}
