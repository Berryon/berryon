import { Image } from "@phosphor-icons/react";
import type { ProjectSummary } from "@repo/shared";
import { useTranslation } from "react-i18next";
import { Link } from "react-router";
import { MediaThumbnail } from "@/components/common/media-thumbnail";
import type { AppLanguage } from "@/i18n/config";
import { formatDate } from "@/i18n/format";
import { projectEditorTypeLabelKey, projectRoute } from "@/lib/project-list-view";
import { ProjectActionsMenu } from "./project-actions-menu";

export function ProjectList({
  projects,
  language,
}: {
  projects: readonly ProjectSummary[];
  language: AppLanguage;
}) {
  const { t } = useTranslation("projects");
  return (
    <div className="overflow-hidden rounded-2xl border border-white/10 bg-white/2">
      <table className="w-full table-fixed border-collapse text-sm">
        <thead className="hidden sm:table-header-group">
          <tr className="border-b border-white/10 text-left text-xs font-medium text-muted-foreground">
            <th scope="col" className="px-4 py-2 font-medium">
              {t("page.listColumnName")}
            </th>
            <th scope="col" className="w-28 px-3 py-2 font-medium">
              {t("page.listColumnType")}
            </th>
            <th scope="col" className="w-40 px-3 py-2 font-medium">
              {t("page.listColumnUpdated")}
            </th>
            <th scope="col" className="w-14 px-3 py-2">
              <span className="sr-only">{t("page.actionsLabel")}</span>
            </th>
          </tr>
        </thead>
        <tbody>
          {projects.map((project) => (
            <tr
              key={project.id}
              className="border-b border-white/5 transition-colors last:border-b-0 hover:bg-white/4"
            >
              <td className="px-3 py-2">
                <Link
                  to={projectRoute(project)}
                  className="flex min-w-0 items-center gap-3 rounded-lg focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
                >
                  <span className="relative block h-9 w-14 shrink-0 overflow-hidden rounded-md bg-muted/60">
                    {project.images?.[0]?.r2Url ? (
                      <MediaThumbnail
                        src={project.images[0].r2Url}
                        mediaType={project.images[0].mediaType}
                        coverSrc={project.images[0].coverUrl}
                        imagePreset="assetCard"
                        videoPreset="assetCard"
                        alt=""
                        className="h-full w-full object-cover"
                        loading="lazy"
                        decoding="async"
                      />
                    ) : (
                      <span className="flex h-full items-center justify-center">
                        <Image className="h-4 w-4 text-muted-foreground/50" aria-hidden />
                      </span>
                    )}
                  </span>
                  <span className="min-w-0">
                    <span className="block truncate font-medium">{project.name}</span>
                    <span className="mt-0.5 block truncate text-xs text-muted-foreground sm:hidden">
                      {t(projectEditorTypeLabelKey(project.editorType))} ·{" "}
                      {formatDate(project.updatedAt, language)}
                    </span>
                  </span>
                </Link>
              </td>
              <td className="hidden px-3 py-2 text-xs text-muted-foreground sm:table-cell">
                {t(projectEditorTypeLabelKey(project.editorType))}
              </td>
              <td className="hidden px-3 py-2 text-xs text-muted-foreground sm:table-cell">
                {formatDate(project.updatedAt, language)}
              </td>
              <td className="px-3 py-2 text-right">
                <div className="flex justify-end">
                  <ProjectActionsMenu
                    project={{
                      id: project.id,
                      name: project.name,
                      editorType: project.editorType,
                      folderId: project.folderId,
                    }}
                  />
                </div>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
