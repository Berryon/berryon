import { Plus, SquaresFour, WarningCircle } from "@phosphor-icons/react";
import { type ReactElement, useEffect } from "react";
import { useTranslation } from "react-i18next";
import { useNavigate } from "react-router";
import { Button } from "@/components/ui/button";
import { useProjectActions } from "@/hooks/use-project-actions";
import { PROJECT_ACTION_ERROR_MAX_AGE_MS } from "@/lib/project-action-state";
import { getCanvasRoute, ROUTES } from "@/lib/routes";
import { cn } from "@/lib/utils";

/**
 * /projects header actions with visible create feedback.
 * "New node canvas" opens the existing /flows/new creator; "New project" creates a
 * blank canvas through the shared project mutations.
 */
export function CreateProjectActions(props: { className?: string }): ReactElement {
  const { t } = useTranslation(["projects", "nodeFlow"]);
  const navigate = useNavigate();
  const actions = useProjectActions("create");
  const { pending, error, errorAt, clearError } = actions;

  useEffect(() => {
    if (errorAt !== null && Date.now() - errorAt > PROJECT_ACTION_ERROR_MAX_AGE_MS) clearError();
  }, [clearError, errorAt]);

  const createBlankCanvas = async () => {
    const result = await actions.createProject({ name: t("home.untitled"), isPublic: false });
    if (result.ok && result.projectId) navigate(getCanvasRoute(result.projectId));
  };

  const retryCreate = async () => {
    const result = await actions.retry();
    if (result?.ok && result.projectId) navigate(getCanvasRoute(result.projectId));
  };

  return (
    <div className={cn("flex flex-wrap items-center gap-2", props.className)} aria-busy={pending}>
      <Button
        type="button"
        variant="outline"
        className="h-10 px-4 text-sm"
        disabled={pending}
        onClick={() => {
          clearError();
          navigate(ROUTES.FLOW_NEW);
        }}
      >
        <SquaresFour className="h-4 w-4" aria-hidden />
        {t("nodeFlow:newProject")}
      </Button>
      <Button
        type="button"
        className="h-10 px-4 text-sm"
        disabled={pending}
        onClick={() => void createBlankCanvas()}
      >
        <Plus className="mr-1 h-5 w-5" aria-hidden />
        {pending ? t("page.creating") : t("page.newProject")}
      </Button>
      {error && (
        <div
          role="alert"
          className="flex w-full flex-wrap items-center gap-2 text-sm text-destructive"
        >
          <WarningCircle className="h-4 w-4 shrink-0" aria-hidden />
          <span>{t("page.createFailed")}</span>
          <Button
            type="button"
            variant="ghost"
            size="sm"
            disabled={pending}
            onClick={() => void retryCreate()}
          >
            {t("page.retry")}
          </Button>
        </div>
      )}
    </div>
  );
}
