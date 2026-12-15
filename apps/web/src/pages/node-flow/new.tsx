import { createNodeFlowDocument } from "@repo/shared";
import { useCallback, useEffect, useRef } from "react";
import { useTranslation } from "react-i18next";
import { Link, useNavigate } from "react-router";
import { Button } from "@/components/ui/button";
import { useCreateProject } from "@/hooks/use-projects";
import { useUserMe } from "@/hooks/use-user-me";
import { getCurrentUserId } from "@/lib/auth-client";
import { getNodeFlowRoute, ROUTES } from "@/lib/routes";
import { canUseVideoWorkspace } from "@/lib/video-workspace";

export function NodeFlowNewPage() {
  const { t } = useTranslation("nodeFlow");
  const navigate = useNavigate();
  const { mutateAsync, isError, isPending } = useCreateProject();
  // The lazy page can finish loading while the route is hidden for a session recheck.
  const { data: user } = useUserMe();
  const ownerId = canUseVideoWorkspace(user) ? user?.id : undefined;
  const started = useRef(false);
  const mounted = useRef(true);
  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
    };
  }, []);
  const create = useCallback(async () => {
    if (!ownerId || getCurrentUserId() !== ownerId) return;
    const document = createNodeFlowDocument();
    try {
      const project = await mutateAsync({
        name: t("title"),
        isPublic: false,
        canvasData: document,
      });
      if (mounted.current && getCurrentUserId() === ownerId)
        navigate(getNodeFlowRoute(project.id), { replace: true });
    } catch {
      /* The mutation exposes the error for retry. */
    }
  }, [mutateAsync, navigate, ownerId, t]);
  useEffect(() => {
    if (!ownerId || started.current) return;
    started.current = true;
    void create();
  }, [create, ownerId]);
  return (
    <div className="flex h-full flex-col items-center justify-center gap-4 bg-background">
      <p role="status">{t(isError ? "loadFailed" : "creating")}</p>
      {isError && (
        <Button disabled={isPending} onClick={() => void create()}>
          {t("retry")}
        </Button>
      )}
      <Button asChild variant="ghost">
        <Link to={ROUTES.FLOW_SHOWCASES}>{t("backToVideos")}</Link>
      </Button>
    </div>
  );
}
