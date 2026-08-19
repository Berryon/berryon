import { Button } from "@/components/ui/button";
import { useCreateProject } from "@/hooks/use-projects";
import { ROUTES, getCanvasRoute } from "@/lib/routes";
import { ArrowClockwise, ArrowLeft, SpinnerGap } from "@phosphor-icons/react";
import { useCallback, useEffect, useRef } from "react";
import { useTranslation } from "react-i18next";
import { Link, useLocation, useNavigate } from "react-router-dom";

export function CanvasNewPage() {
  const { t } = useTranslation(["projects", "canvas"]);
  const location = useLocation();
  const navigate = useNavigate();
  const createProject = useCreateProject();
  const hasStartedRef = useRef(false);
  const isMountedRef = useRef(false);
  const activeAttemptRef = useRef(0);

  useEffect(() => {
    isMountedRef.current = true;
    return () => {
      isMountedRef.current = false;
    };
  }, []);

  const createCanvas = useCallback(async () => {
    const attempt = activeAttemptRef.current + 1;
    activeAttemptRef.current = attempt;
    createProject.reset();

    try {
      const project = await createProject.mutateAsync({
        name: t("home.untitled"),
        isPublic: false,
      });
      if (!isMountedRef.current || activeAttemptRef.current !== attempt) return;
      navigate(`${getCanvasRoute(project.id)}${location.search}`, { replace: true });
    } catch {
      // The mutation state renders the recoverable error UI.
    }
  }, [createProject, location.search, navigate, t]);

  useEffect(() => {
    if (hasStartedRef.current) return;
    hasStartedRef.current = true;
    void createCanvas();
  }, [createCanvas]);

  if (createProject.isError) {
    return (
      <div className="flex h-full items-center justify-center bg-background px-6">
        <div className="flex max-w-sm flex-col items-center text-center">
          <p className="text-lg font-medium text-foreground">{t("home.createCanvasFailed")}</p>
          <p className="mt-2 text-sm text-muted-foreground">
            {t("home.createCanvasFailedDescription")}
          </p>
          <div className="mt-6 flex flex-wrap justify-center gap-3">
            <Button type="button" onClick={() => void createCanvas()}>
              <ArrowClockwise aria-hidden={true} />
              {t("home.retryCreateCanvas")}
            </Button>
            <Button asChild variant="outline">
              <Link to={ROUTES.PROJECTS}>
                <ArrowLeft aria-hidden={true} />
                {t("canvas:page.backToProjects")}
              </Link>
            </Button>
          </div>
        </div>
      </div>
    );
  }

  return (
    <output
      className="flex h-full items-center justify-center bg-background px-6"
      aria-live="polite"
      aria-busy="true"
    >
      <div className="flex max-w-sm flex-col items-center text-center">
        <div className="flex h-12 w-12 items-center justify-center rounded-full bg-muted">
          <SpinnerGap className="h-5 w-5 animate-spin text-foreground" aria-hidden={true} />
        </div>
        <p className="mt-5 text-lg font-medium text-foreground">{t("home.creatingCanvas")}</p>
        <p className="mt-2 text-sm text-muted-foreground">{t("home.creatingCanvasDescription")}</p>
      </div>
    </output>
  );
}
