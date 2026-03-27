import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardTitle } from "@/components/ui/card";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  useCreateProject,
  useDeleteProject,
  useProjects,
  useUpdateProject,
} from "@/hooks/use-projects";
import { formatDate } from "@/i18n/format";
import { getCanvasRoute } from "@/lib/routes";
import { zodResolver } from "@hookform/resolvers/zod";
import {
  DotsThreeVertical,
  FolderPlus,
  Image,
  PencilSimple,
  Plus,
  Trash,
} from "@phosphor-icons/react";
import { createProjectSchema } from "@repo/shared";
import { motion } from "framer-motion";
import { useState } from "react";
import { useForm } from "react-hook-form";
import { useTranslation } from "react-i18next";
import { Link, useNavigate } from "react-router-dom";
import type { z } from "zod";

const fadeInUp = {
  initial: { opacity: 0, y: 20 },
  animate: { opacity: 1, y: 0 },
};

type CreateProjectFormData = z.infer<typeof createProjectSchema>;

export function ProjectsPage() {
  const navigate = useNavigate();
  const [isCreateDialogOpen, setIsCreateDialogOpen] = useState(false);
  const [renameTarget, setRenameTarget] = useState<{
    id: string;
    name: string;
  } | null>(null);
  const [renameValue, setRenameValue] = useState("");
  const { data, isLoading } = useProjects();
  const createProject = useCreateProject();
  const deleteProject = useDeleteProject();
  const updateProject = useUpdateProject();
  const { t, i18n } = useTranslation("projects");
  const language = i18n.resolvedLanguage === "zh-CN" ? "zh-CN" : "en";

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

  const handleDelete = async (id: string) => {
    if (window.confirm(t("page.deleteConfirm"))) {
      try {
        await deleteProject.mutateAsync(id);
      } catch {
        // Error is handled by the mutation
      }
    }
  };

  const handleStartRename = (id: string, currentName: string) => {
    setRenameTarget({ id, name: currentName });
    setRenameValue(currentName);
  };

  const handleRenameSubmit = async () => {
    if (!renameTarget || !renameValue.trim()) return;
    try {
      await updateProject.mutateAsync({
        id: renameTarget.id,
        data: { name: renameValue.trim() },
      });
    } catch {
      // Error is handled by the mutation
    }
    setRenameTarget(null);
  };

  return (
    <div className="mx-auto w-full max-w-6xl px-5 py-8 sm:px-6">
      <motion.div
        variants={fadeInUp}
        initial="initial"
        animate="animate"
        transition={{ duration: 0.4 }}
        className="rounded-2xl bg-white/[0.02] p-5 sm:p-6"
      >
        <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <p className="text-sm font-medium tracking-wide text-muted-foreground">
              Project Library
            </p>
            <h1 className="mt-3 text-4xl font-semibold tracking-tight">{t("page.title")}</h1>
          </div>

          <Dialog open={isCreateDialogOpen} onOpenChange={setIsCreateDialogOpen}>
            <DialogTrigger asChild>
              <Button className="h-10 px-4 text-sm">
                <Plus className="mr-1 h-5 w-5" />
                {t("page.newProject")}
              </Button>
            </DialogTrigger>
            <DialogContent>
              <form onSubmit={form.handleSubmit(onSubmit)}>
                <DialogHeader>
                  <DialogTitle>{t("page.createTitle")}</DialogTitle>
                  <DialogDescription>{t("page.createDescription")}</DialogDescription>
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
                      <p className="text-sm text-destructive">
                        {form.formState.errors.name.message}
                      </p>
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
                  <Button
                    type="button"
                    variant="outline"
                    onClick={() => setIsCreateDialogOpen(false)}
                  >
                    {t("page.cancel")}
                  </Button>
                  <Button type="submit" disabled={createProject.isPending}>
                    {createProject.isPending ? t("page.creating") : t("page.create")}
                  </Button>
                </DialogFooter>
              </form>
            </DialogContent>
          </Dialog>
        </div>
      </motion.div>

      <motion.div
        variants={fadeInUp}
        initial="initial"
        animate="animate"
        transition={{ duration: 0.4, delay: 0.1 }}
        className="mt-6"
      >
        {isLoading ? (
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {[
              "projects-skeleton-1",
              "projects-skeleton-2",
              "projects-skeleton-3",
              "projects-skeleton-4",
              "projects-skeleton-5",
              "projects-skeleton-6",
            ].map((skeletonId) => (
              <Card
                key={skeletonId}
                className="h-48 animate-pulse border-white/10 bg-white/[0.04]"
              />
            ))}
          </div>
        ) : !data?.projects || data.projects.length === 0 ? (
          <Card className="flex flex-col items-center justify-center border-white/10 bg-white/[0.02] p-12 text-center">
            <FolderPlus className="h-12 w-12 text-muted-foreground" />
            <CardTitle className="mt-4 text-xl">{t("page.emptyTitle")}</CardTitle>
            <CardDescription className="mt-1">{t("page.emptyDescription")}</CardDescription>
            <Button className="mt-6" onClick={() => setIsCreateDialogOpen(true)}>
              <Plus className="mr-2 h-5 w-5" />
              {t("page.create")}
            </Button>
          </Card>
        ) : (
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {data.projects.map((project) => (
              <Link key={project.id} to={getCanvasRoute(project.id)}>
                <Card className="group overflow-hidden border-white/10 bg-white/[0.02] transition-colors hover:bg-white/[0.05]">
                  <div className="relative aspect-[16/10] bg-muted/60">
                    {project.images?.[0]?.r2Url ? (
                      <img
                        src={project.images[0].r2Url}
                        alt={project.name}
                        className="h-full w-full object-cover transition-transform group-hover:scale-105"
                      />
                    ) : (
                      <div className="flex h-full items-center justify-center">
                        <Image className="h-8 w-8 text-muted-foreground/50" />
                      </div>
                    )}

                    {/* Actions Dropdown */}
                    <div className="absolute right-2 top-2 opacity-0 transition-opacity group-hover:opacity-100">
                      <DropdownMenu>
                        <DropdownMenuTrigger asChild>
                          <Button
                            variant="secondary"
                            size="icon"
                            className="h-9 w-9 border border-white/10 bg-black/55 hover:bg-black/70"
                            onClick={(e) => e.preventDefault()}
                          >
                            <DotsThreeVertical className="h-5 w-5" />
                          </Button>
                        </DropdownMenuTrigger>
                        <DropdownMenuContent align="end">
                          <DropdownMenuItem
                            onClick={(e) => {
                              e.preventDefault();
                              handleStartRename(project.id, project.name);
                            }}
                          >
                            <PencilSimple className="mr-2 h-4 w-4" />
                            {t("page.rename")}
                          </DropdownMenuItem>
                          <DropdownMenuSeparator />
                          <DropdownMenuItem
                            className="text-destructive focus:text-destructive"
                            onClick={(e) => {
                              e.preventDefault();
                              handleDelete(project.id);
                            }}
                          >
                            <Trash className="mr-2 h-4 w-4" />
                            {t("page.delete")}
                          </DropdownMenuItem>
                        </DropdownMenuContent>
                      </DropdownMenu>
                    </div>
                  </div>

                  <CardContent className="p-3">
                    <p className="line-clamp-1 text-sm font-medium">{project.name}</p>
                    <p className="mt-1 text-xs text-muted-foreground">
                      {formatDate(project.updatedAt, language)}
                    </p>
                  </CardContent>
                </Card>
              </Link>
            ))}
          </div>
        )}
      </motion.div>

      {/* Rename Dialog */}
      <Dialog open={renameTarget !== null} onOpenChange={(open) => !open && setRenameTarget(null)}>
        <DialogContent>
          <form
            onSubmit={(e) => {
              e.preventDefault();
              handleRenameSubmit();
            }}
          >
            <DialogHeader>
              <DialogTitle>{t("page.rename")}</DialogTitle>
              <DialogDescription>{t("page.nameLabel")}</DialogDescription>
            </DialogHeader>
            <div className="py-4">
              <Input
                autoFocus
                value={renameValue}
                onChange={(e) => setRenameValue(e.target.value)}
                placeholder={t("page.namePlaceholder")}
              />
            </div>
            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setRenameTarget(null)}>
                {t("page.cancel")}
              </Button>
              <Button type="submit" disabled={updateProject.isPending || !renameValue.trim()}>
                {updateProject.isPending ? t("page.creating") : t("page.rename")}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
}
