import { FlowArrow, Kanban } from "@phosphor-icons/react";
import { useTranslation } from "react-i18next";
import { Link } from "react-router";
import { MediaThumbnail } from "@/components/common/media-thumbnail";
import { useProjects } from "@/hooks/use-projects";
import { projectRoute } from "@/lib/project-list-view";
import { ROUTES } from "@/lib/routes";

export interface SidebarRecentProject {
  id: string;
  name: string;
  editorType?: string;
  thumbnail?: string | null;
}

export function SidebarRecents({
  ownerId,
  onNavigate,
  state,
}: {
  ownerId: string;
  onNavigate: () => void;
  state?: { restoreMobileMenuFocus: boolean };
}) {
  const { data } = useProjects(1, 5, { ownerId }, { sort: "updatedAt", order: "desc" });
  return (
    <SidebarRecentsList projects={data?.projects ?? []} onNavigate={onNavigate} state={state} />
  );
}

function RecentProjectThumbnail({ project }: { project: SidebarRecentProject }) {
  const FallbackIcon = project.editorType === "flow" ? FlowArrow : Kanban;
  return (
    <span className="flex h-[22px] w-[22px] shrink-0 items-center justify-center overflow-hidden rounded-[5px] border border-border/60 bg-secondary text-muted-foreground/75">
      {project.thumbnail ? (
        <MediaThumbnail
          src={project.thumbnail}
          imagePreset="previewSmall"
          alt=""
          className="h-full w-full object-cover"
          showFallbackIcon={false}
        />
      ) : (
        <FallbackIcon size={12} aria-hidden={true} />
      )}
    </span>
  );
}

export function SidebarRecentsList({
  projects,
  onNavigate,
  state,
}: {
  projects: readonly SidebarRecentProject[];
  onNavigate: () => void;
  state?: { restoreMobileMenuFocus: boolean };
}) {
  const { t } = useTranslation("projects");
  if (!projects.length) return null;
  return (
    <section
      aria-label={t("home.recentProjects")}
      data-sidebar-recents
      className="mt-2.5 border-t border-border/60 pt-2.5"
    >
      <div className="mb-1 flex items-center justify-between gap-2 px-2">
        <h2 className="text-[11px] font-medium uppercase tracking-[0.06em] text-muted-foreground/75">
          {t("home.recentProjects")}
        </h2>
        <Link
          to={ROUTES.PROJECTS}
          state={state}
          onClick={onNavigate}
          className="text-[11px] text-muted-foreground transition-colors hover:text-foreground"
        >
          {t("home.catalog.viewAll")}
        </Link>
      </div>
      <div className="space-y-0.5">
        {projects.slice(0, 5).map((project) => (
          <Link
            key={project.id}
            title={project.name}
            to={projectRoute(project)}
            state={state}
            onClick={onNavigate}
            className="flex items-center gap-2 rounded-lg px-2 py-1 text-[12.5px] text-muted-foreground transition-colors hover:bg-accent/60 hover:text-foreground"
          >
            <RecentProjectThumbnail project={project} />
            <span className="truncate">{project.name || t("home.untitled")}</span>
          </Link>
        ))}
      </div>
    </section>
  );
}
