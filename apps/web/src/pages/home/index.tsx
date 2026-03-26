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
import { getCanvasRoute } from "@/lib/routes";
import { useAIStore } from "@/stores/use-ai-store";
import { zodResolver } from "@hookform/resolvers/zod";
import { createProjectSchema } from "@repo/shared";
import { useState } from "react";
import { useForm } from "react-hook-form";
import { useTranslation } from "react-i18next";
import { useNavigate } from "react-router-dom";
import type { z } from "zod";
import { HomePromptPanel } from "./home-prompt-panel";
import { RecentProjectsSection } from "./recent-projects-section";

type CreateProjectFormData = z.infer<typeof createProjectSchema>;

export function HomePage() {
  const navigate = useNavigate();
  const [isCreateDialogOpen, setIsCreateDialogOpen] = useState(false);
  const { data: projectsData, isLoading: isLoadingProjects } = useProjects(1, 10);
  const createProject = useCreateProject();
  const { t, i18n } = useTranslation("projects");
  const { currentPrompt, setCurrentPrompt } = useAIStore();
  const language = i18n.resolvedLanguage === "zh-CN" ? "zh-CN" : "en";
  const updatedLabel = language === "zh-CN" ? "更新于" : "Updated";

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
      // Keep the store prompt so the canvas can auto-generate on mount
      navigate(getCanvasRoute(project.id));
    } catch {
      // Error is handled by the mutation
    }
  };

  const recentProjects = projectsData?.projects || [];

  return (
    <div className="flex-1 overflow-auto">
      <div className="mx-auto w-full max-w-5xl px-5 py-8 sm:px-6">
        <HomePromptPanel
          language={language}
          title={t("home.title")}
          description={t("home.description")}
          currentPrompt={currentPrompt}
          setCurrentPrompt={setCurrentPrompt}
          isCreating={createProject.isPending}
          onCreate={handleQuickCreate}
        />

        <RecentProjectsSection
          language={language}
          title={t("home.recentProjects")}
          updatedLabel={updatedLabel}
          isLoadingProjects={isLoadingProjects}
          recentProjects={recentProjects}
          onCreateBlank={() => setIsCreateDialogOpen(true)}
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
