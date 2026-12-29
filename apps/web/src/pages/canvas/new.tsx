import { ArrowClockwise, ArrowLeft } from "@phosphor-icons/react";
import { useCallback, useEffect, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { Link, useLocation, useNavigate } from "react-router";
import { BerryonLoader } from "@/components/common/berryon-loader";
import { Button } from "@/components/ui/button";
import { useCreateProject } from "@/hooks/use-projects";
import type { PendingGenerationDraft } from "@/lib/generation-params";
import { createGpt25TrialDraft } from "@/lib/gpt25-launch";
import { savePendingGenerationDraft } from "@/lib/pending-generation-draft-storage";
import { getCanvasRoute, ROUTES } from "@/lib/routes";
import { createSkincarePackagingTrialDraft } from "@/lib/skincare-packaging-launch";

function readProjectName(state: unknown): string {
  const name = (state as { projectName?: unknown } | null)?.projectName;
  return typeof name === "string" ? name.trim().slice(0, 50) : "";
}

export function CanvasNewPage() {
  const { t } = useTranslation(["projects", "canvas"]);
  const location = useLocation();
  const navigate = useNavigate();
  const createProject = useCreateProject();
  const [draftSaveFailed, setDraftSaveFailed] = useState(false);
  const createdProjectRef = useRef<string | null>(null);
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
    setDraftSaveFailed(false);

    try {
      const project = createdProjectRef.current
        ? { id: createdProjectRef.current }
        : await createProject.mutateAsync({
            name: readProjectName(location.state) || t("home.untitled"),
            isPublic: false,
          });
      createdProjectRef.current = project.id;
      if (!isMountedRef.current || activeAttemptRef.current !== attempt) return;
      const search = new URLSearchParams(location.search);
      let draft: PendingGenerationDraft | undefined;
      switch (search.get("example")) {
        case "gpt-image-25":
          draft = { ...createGpt25TrialDraft(), mode: "agent" };
          break;
        case "skincare-packaging-design":
          draft = createSkincarePackagingTrialDraft();
          break;
      }
      if (draft) {
        if (!savePendingGenerationDraft(project.id, draft)) {
          setDraftSaveFailed(true);
          return;
        }
        search.delete("example");
      }
      const query = search.toString();
      navigate(`${getCanvasRoute(project.id)}${query ? `?${query}` : ""}`, { replace: true });
    } catch {
      // The mutation state renders the recoverable error UI.
    }
  }, [createProject, location.search, location.state, navigate, t]);

  useEffect(() => {
    if (hasStartedRef.current) return;
    hasStartedRef.current = true;
    void createCanvas();
  }, [createCanvas]);

  if (createProject.isError || draftSaveFailed) {
    return (
      <div className="flex h-full items-center justify-center bg-background px-6">
        <div className="flex max-w-sm flex-col items-center text-center">
          <p className="text-lg font-medium text-foreground">{t("home.createCanvasFailed")}</p>
          <p className="mt-2 text-sm text-muted-foreground">
            {draftSaveFailed ? t("home.draftSaveFailed") : t("home.createCanvasFailedDescription")}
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
          <BerryonLoader size="region" />
        </div>
        <p className="mt-5 text-lg font-medium text-foreground">{t("home.creatingCanvas")}</p>
        <p className="mt-2 text-sm text-muted-foreground">{t("home.creatingCanvasDescription")}</p>
      </div>
    </output>
  );
}
