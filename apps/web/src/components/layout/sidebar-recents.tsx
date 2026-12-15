import { useTranslation } from "react-i18next";
import { Link } from "react-router";
import { MediaThumbnail } from "@/components/common/media-thumbnail";
import { useProjects } from "@/hooks/use-projects";
import { isFlowProject, projectRoute } from "@/lib/project-list-view";
import { ROUTES } from "@/lib/routes";
import { DESIGN_WORKSPACE_ICON, VIDEO_WORKSPACE_ICON } from "./sidebar-navigation";

export interface SidebarRecentProject {
  id: string;
  name: string;
  editorType?: string;
  thumbnail?: string | null;
}

/**
 * Recent work across both workspaces. Users who cannot use Video only see design projects, so
 * the list (and its "view all" link to Design) looks exactly as it did before Video existed.
 */
export function SidebarRecents({
  ownerId,
  canUseVideo,
  onNavigate,
  state,
}: {
  ownerId: string;
  canUseVideo: boolean;
  onNavigate: () => void;
  state?: { restoreMobileMenuFocus: boolean };
}) {
  const { data } = useProjects(
    1,
    5,
    { ownerId },
    { sort: "updatedAt", order: "desc", ...(canUseVideo ? {} : { editorType: "canvas" }) },
  );
  return (
    <SidebarRecentsList
      projects={data?.projects ?? []}
      showTypes={canUseVideo}
      onNavigate={onNavigate}
      state={state}
    />
  );
}

function RecentProjectThumbnail({ project }: { project: SidebarRecentProject }) {
  const FallbackIcon = isFlowProject(project.editorType)
    ? VIDEO_WORKSPACE_ICON
    : DESIGN_WORKSPACE_ICON;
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
  showTypes,
  onNavigate,
  state,
}: {
  projects: readonly SidebarRecentProject[];
  /** Mark each row Design or Video; only meaningful when the list can mix both. */
  showTypes: boolean;
  onNavigate: () => void;
  state?: { restoreMobileMenuFocus: boolean };
}) {
  const { t } = useTranslation(["app", "projects"]);
  const visible = showTypes
    ? projects
    : projects.filter((project) => !isFlowProject(project.editorType));
  if (!visible.length) return null;
  return (
    <section
      aria-label={t("sidebar.recent")}
      data-sidebar-recents
      className="mt-2.5 border-t border-border/60 pt-2.5"
    >
      <div className="mb-1 flex items-center justify-between gap-2 px-2">
        <h2 className="text-[11px] font-medium uppercase tracking-[0.06em] text-muted-foreground/75">
          {t("sidebar.recent")}
        </h2>
        {/* A mixed list has no single "all" page; Design alone links to its list. */}
        {showTypes ? null : (
          <Link
            to={ROUTES.PROJECTS}
            state={state}
            onClick={onNavigate}
            className="text-[11px] text-muted-foreground transition-colors hover:text-foreground"
          >
            {t("projects:home.catalog.viewAll")}
          </Link>
        )}
      </div>
      <ul className="space-y-0.5">
        {visible.slice(0, 5).map((project) => {
          const isVideo = isFlowProject(project.editorType);
          const TypeIcon = isVideo ? VIDEO_WORKSPACE_ICON : DESIGN_WORKSPACE_ICON;
          return (
            <li key={project.id}>
              <Link
                title={project.name}
                to={projectRoute(project)}
                state={state}
                onClick={onNavigate}
                data-editor-type={isVideo ? "flow" : "canvas"}
                className="flex items-center gap-2 rounded-lg px-2 py-1 text-[12.5px] text-muted-foreground transition-colors hover:bg-accent/60 hover:text-foreground"
              >
                <RecentProjectThumbnail project={project} />
                <span className="min-w-0 flex-1 truncate">
                  {project.name || t("projects:home.untitled")}
                </span>
                {showTypes ? (
                  <>
                    <TypeIcon
                      size={13}
                      className="shrink-0 opacity-70"
                      data-recent-type={isVideo ? "video" : "design"}
                      aria-hidden={true}
                    />
                    <span className="sr-only">
                      {isVideo ? t("sidebar.videoProject") : t("sidebar.designProject")}
                    </span>
                  </>
                ) : null}
              </Link>
            </li>
          );
        })}
      </ul>
    </section>
  );
}
