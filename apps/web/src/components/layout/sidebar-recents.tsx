import { useTranslation } from "react-i18next";
import { Link } from "react-router";
import { useProjects } from "@/hooks/use-projects";
import { projectRoute } from "@/lib/project-list-view";
import { ROUTES } from "@/lib/routes";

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
export function SidebarRecentsList({
  projects,
  onNavigate,
  state,
}: {
  projects: readonly { id: string; name: string; editorType?: string }[];
  onNavigate: () => void;
  state?: { restoreMobileMenuFocus: boolean };
}) {
  const { t } = useTranslation("projects");
  if (!projects.length) return null;
  return (
    <section
      aria-label={t("home.recentProjects")}
      className="mb-2 ml-4 border-l border-border pl-3 pr-2 py-1"
    >
      <div className="mb-1 flex items-center justify-between gap-1 text-xs text-muted-foreground">
        <h2>{t("home.recentProjects")}</h2>
        <Link to={ROUTES.PROJECTS} state={state} onClick={onNavigate} className="hover:underline">
          {t("home.catalog.viewAll")}
        </Link>
      </div>
      {projects.slice(0, 5).map((project) => (
        <Link
          key={project.id}
          title={project.name}
          to={projectRoute(project)}
          state={state}
          onClick={onNavigate}
          className="block truncate rounded-md py-1.5 text-sm text-muted-foreground hover:text-foreground"
        >
          {project.name || t("home.untitled")}
        </Link>
      ))}
    </section>
  );
}
