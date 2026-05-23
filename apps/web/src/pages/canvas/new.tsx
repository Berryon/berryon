import { Button } from "@/components/ui/button";
import { useCreateProject } from "@/hooks/use-projects";
import { ROUTES, getCanvasRoute } from "@/lib/routes";
import { ArrowLeft } from "@phosphor-icons/react";
import { useEffect, useRef } from "react";
import { useTranslation } from "react-i18next";
import { Link, useLocation, useNavigate } from "react-router-dom";

export function CanvasNewPage() {
  const { t } = useTranslation(["projects", "canvas"]);
  const location = useLocation();
  const navigate = useNavigate();
  const createProject = useCreateProject();
  const hasStartedRef = useRef(false);

  useEffect(() => {
    if (hasStartedRef.current) return;
    hasStartedRef.current = true;
    let cancelled = false;

    async function createCanvas() {
      const project = await createProject.mutateAsync({
        name: t("home.untitled"),
        isPublic: false,
      });
      if (cancelled) return;
      navigate(`${getCanvasRoute(project.id)}${location.search}`, { replace: true });
    }

    void createCanvas().catch(() => {
      // The mutation state renders the error fallback.
    });
    return () => {
      cancelled = true;
    };
  }, [createProject, location.search, navigate, t]);

  if (createProject.isError) {
    return (
      <div className="flex h-screen flex-col items-center justify-center gap-4 bg-background">
        <p className="text-destructive">{t("home.createCanvasFailed")}</p>
        <Button asChild variant="outline">
          <Link to={ROUTES.PROJECTS}>
            <ArrowLeft className="mr-2 h-4 w-4" />
            {t("canvas:page.backToProjects")}
          </Link>
        </Button>
      </div>
    );
  }

  return (
    <div className="flex h-screen items-center justify-center bg-background">
      <div className="text-muted-foreground">{t("home.creating")}</div>
    </div>
  );
}
