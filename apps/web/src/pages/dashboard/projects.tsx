import { useConfirm } from "@/components/common/dialogs";
import { CdnMediaPreview } from "@/components/common/optimized-cdn-image";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardTitle } from "@/components/ui/card";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Input } from "@/components/ui/input";
import { useSaveBrandBrief } from "@/hooks/use-brand-brief";
import {
  useCreateProject,
  useDeleteProject,
  useProjects,
  useUpdateProject,
} from "@/hooks/use-projects";
import { formatDate } from "@/i18n/format";
import { createDraftBrandBrief } from "@/lib/brand-brief";
import { getBrandSetupRoute, getCanvasRoute } from "@/lib/routes";
import {
  DotsThreeVertical,
  FolderPlus,
  Image,
  PaintBrush,
  PencilSimple,
  Plus,
  Trash,
} from "@phosphor-icons/react";
import { motion } from "framer-motion";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { Link, useNavigate } from "react-router-dom";
import { toast } from "sonner";

const fadeInUp = {
  initial: { opacity: 0, y: 20 },
  animate: { opacity: 1, y: 0 },
};

export function ProjectsPage() {
  const navigate = useNavigate();
  const [renameTarget, setRenameTarget] = useState<{
    id: string;
    name: string;
  } | null>(null);
  const [renameValue, setRenameValue] = useState("");
  const { data, isLoading } = useProjects();
  const createProject = useCreateProject();
  const saveBrandBrief = useSaveBrandBrief();
  const deleteProject = useDeleteProject();
  const updateProject = useUpdateProject();
  const { t, i18n } = useTranslation("projects");
  const language = i18n.resolvedLanguage === "zh-CN" ? "zh-CN" : "en";
  const confirm = useConfirm();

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

  const handleCreateBrandCanvas = async () => {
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

  const handleDelete = async (id: string) => {
    const ok = await confirm({
      title: t("page.deleteConfirm.title"),
      description: t("page.deleteConfirm.description"),
      tone: "destructive",
    });
    if (!ok) return;
    try {
      await deleteProject.mutateAsync(id);
    } catch {
      // Error is handled by the mutation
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

          <div className="flex flex-wrap items-center gap-2">
            <Button
              variant="outline"
              className="h-10 px-4 text-sm"
              onClick={handleCreateBrandCanvas}
              disabled={createProject.isPending || saveBrandBrief.isPending}
            >
              <PaintBrush className="mr-1 h-5 w-5" />
              {saveBrandBrief.isPending ? t("page.creating") : t("page.newBrandCanvas")}
            </Button>
            <Button
              className="h-10 px-4 text-sm"
              onClick={handleCreateBlank}
              disabled={createProject.isPending || saveBrandBrief.isPending}
            >
              <Plus className="mr-1 h-5 w-5" />
              {createProject.isPending ? t("page.creating") : t("page.newProject")}
            </Button>
          </div>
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
            <Button className="mt-6" onClick={handleCreateBlank} disabled={createProject.isPending}>
              <Plus className="mr-2 h-5 w-5" />
              {createProject.isPending ? t("page.creating") : t("page.create")}
            </Button>
          </Card>
        ) : (
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {data.projects.map((project) => (
              <Link key={project.id} to={getCanvasRoute(project.id)}>
                <Card className="group overflow-hidden border-white/10 bg-white/[0.02] transition-colors hover:bg-white/[0.05]">
                  <div className="relative aspect-[16/10] bg-muted/60">
                    {project.images?.[0]?.r2Url ? (
                      <CdnMediaPreview
                        src={project.images[0].r2Url}
                        mediaType={project.images[0].mediaType}
                        imagePreset="projectCard"
                        videoPreset="assetCard"
                        alt={project.name}
                        className="h-full w-full object-cover transition-transform group-hover:scale-105"
                        loading="lazy"
                        decoding="async"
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
