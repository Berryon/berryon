import { Image, Video } from "@phosphor-icons/react";
import { useTranslation } from "react-i18next";
import { Link } from "react-router";
import { MediaThumbnail } from "@/components/common/media-thumbnail";
import { useProjects } from "@/hooks/use-projects";
import { prefetchCanvasRoute } from "@/lib/canvas-prefetch";
import { isFlowProject, projectRoute } from "@/lib/project-list-view";
import { ROUTES } from "@/lib/routes";

const RECENT_PROJECT_COUNT = 6;

export function RecentProjects() {
  const { t } = useTranslation("projects");
  const { data } = useProjects(1, RECENT_PROJECT_COUNT, undefined, {
    sort: "updatedAt",
    order: "desc",
  });
  const projects = data?.projects ?? [];
  if (projects.length === 0) return null;

  return (
    <section data-recent-projects aria-labelledby="recent-projects-title" className="mb-7">
      <div className="mb-3 flex items-baseline justify-between gap-3">
        <h2 id="recent-projects-title" className="text-[13px] font-medium text-muted-foreground">
          {t("home.recentProjects")}
        </h2>
        <Link
          to={ROUTES.PROJECTS}
          className="rounded text-xs text-muted-foreground transition-colors hover:text-foreground focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-ring"
        >
          {t("home.viewAll")}
        </Link>
      </div>
      <ul className="-mx-3 flex snap-x scroll-px-3 gap-3 overflow-x-auto px-3 pb-1 [scrollbar-width:none] sm:mx-0 sm:px-0 lg:grid lg:grid-cols-6 lg:overflow-visible">
        {projects.map((project) => {
          const cover = project.images?.[0];
          const src = cover?.r2Url || project.thumbnail;
          const EditorIcon = isFlowProject(project.editorType) ? Video : Image;
          const prefetch = () =>
            prefetchCanvasRoute(project.id, project.editorType, project.userId);
          return (
            <li key={project.id} className="w-40 shrink-0 snap-start lg:w-auto">
              <Link
                to={projectRoute(project)}
                onPointerEnter={prefetch}
                onFocus={prefetch}
                className="group block rounded-xl focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring"
              >
                <span className="flex aspect-[16/10] items-center justify-center overflow-hidden rounded-xl bg-white/[0.05]">
                  {src ? (
                    <MediaThumbnail
                      src={src}
                      mediaType={cover?.mediaType}
                      coverSrc={cover?.coverUrl}
                      imagePreset="projectCard"
                      videoPreset="assetCard"
                      alt=""
                      loading="lazy"
                      decoding="async"
                      className="size-full object-cover transition-opacity group-hover:opacity-85"
                    />
                  ) : (
                    <EditorIcon className="size-6 text-muted-foreground/50" aria-hidden />
                  )}
                </span>
                <span className="mt-1.5 flex items-center gap-1.5 text-[13px] text-foreground">
                  <EditorIcon className="size-3.5 shrink-0 text-muted-foreground" aria-hidden />
                  <span className="truncate">{project.name}</span>
                </span>
              </Link>
            </li>
          );
        })}
      </ul>
    </section>
  );
}
