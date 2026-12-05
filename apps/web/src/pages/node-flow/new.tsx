import { createNodeFlowDocument } from "@repo/shared";
import { useCallback, useEffect, useRef } from "react";
import { useTranslation } from "react-i18next";
import { Link, useNavigate } from "react-router";
import { Button } from "@/components/ui/button";
import { useCreateProject } from "@/hooks/use-projects";
import { getNodeFlowRoute, ROUTES } from "@/lib/routes";

export function NodeFlowNewPage() {
  const { t } = useTranslation("nodeFlow");
  const navigate = useNavigate();
  const { mutateAsync, isError, isPending } = useCreateProject();
  const started = useRef(false);
  const mounted = useRef(true);
  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
    };
  }, []);
  const create = useCallback(async () => {
    const document = createNodeFlowDocument();
    try {
      const project = await mutateAsync({
        name: t("title"),
        isPublic: false,
        canvasData: document,
      });
      if (mounted.current) navigate(getNodeFlowRoute(project.id), { replace: true });
    } catch {
      /* The mutation exposes the error for retry. */
    }
  }, [mutateAsync, navigate, t]);
  useEffect(() => {
    if (started.current) return;
    started.current = true;
    void create();
  }, [create]);
  return (
    <div className="flex h-full flex-col items-center justify-center gap-4 bg-background">
      <p role="status">{t(isError ? "loadFailed" : "creating")}</p>
      {isError && (
        <Button disabled={isPending} onClick={() => void create()}>
          {t("retry")}
        </Button>
      )}
      <Button asChild variant="ghost">
        <Link to={ROUTES.PROJECTS}>{t("backToProjects")}</Link>
      </Button>
    </div>
  );
}
