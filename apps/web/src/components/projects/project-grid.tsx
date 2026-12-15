import { Image, Video } from "@phosphor-icons/react";
import type { ProjectSummary } from "@repo/shared";
import { Link } from "react-router";
import { MediaThumbnail } from "@/components/common/media-thumbnail";
import { Card, CardContent } from "@/components/ui/card";
import type { AppLanguage } from "@/i18n/config";
import { formatDate } from "@/i18n/format";
import { prefetchCanvasRoute } from "@/lib/canvas-prefetch";
import { isFlowProject, projectRoute } from "@/lib/project-list-view";
import { ProjectActionsMenu } from "./project-actions-menu";

export function ProjectGrid({
  projects,
  language,
}: {
  projects: readonly ProjectSummary[];
  language: AppLanguage;
}) {
  return (
    <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
      {projects.map((project) => (
        <div key={project.id} className="group relative">
          <Link
            to={projectRoute(project)}
            onPointerEnter={() =>
              prefetchCanvasRoute(project.id, project.editorType, project.userId)
            }
            onFocus={() => prefetchCanvasRoute(project.id, project.editorType, project.userId)}
            className="block rounded-2xl focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
          >
            <Card className="overflow-hidden border-white/10 bg-white/2 transition-colors hover:bg-white/5">
              <div className="relative aspect-16/10 bg-muted/60">
                {project.images?.[0]?.r2Url || project.thumbnail ? (
                  <MediaThumbnail
                    src={project.images?.[0]?.r2Url || project.thumbnail}
                    mediaType={project.images?.[0]?.mediaType}
                    coverSrc={project.images?.[0]?.coverUrl}
                    imagePreset="projectCard"
                    videoPreset="assetCard"
                    alt={project.name}
                    className="h-full w-full object-cover transition-transform group-hover:scale-105"
                    loading="lazy"
                    decoding="async"
                  />
                ) : (
                  <div className="flex h-full items-center justify-center">
                    {isFlowProject(project.editorType) ? (
                      <Video className="h-8 w-8 text-muted-foreground/50" aria-hidden />
                    ) : (
                      <Image className="h-8 w-8 text-muted-foreground/50" aria-hidden />
                    )}
                  </div>
                )}
              </div>
              <CardContent className="p-3">
                <p className="line-clamp-1 text-sm font-medium">{project.name}</p>
                <p className="mt-1 text-xs text-muted-foreground">
                  {formatDate(project.updatedAt, language)}
                </p>
              </CardContent>
            </Card>
          </Link>
          {/* Actions live outside the Link so opening the menu never navigates. */}
          <div className="absolute right-2 top-2 opacity-0 transition-opacity focus-within:opacity-100 group-hover:opacity-100 has-data-[state=open]:opacity-100">
            <ProjectActionsMenu
              project={{
                id: project.id,
                name: project.name,
                editorType: project.editorType,
                folderId: project.folderId,
              }}
            />
          </div>
        </div>
      ))}
    </div>
  );
}
