import { createNodeFlowDocument } from "@repo/shared";
import { useCallback, useEffect, useRef } from "react";
import { useTranslation } from "react-i18next";
import { Link, useNavigate, useSearchParams } from "react-router";
import { Button } from "@/components/ui/button";
import { env } from "@/env";
import { useCreateProject } from "@/hooks/use-projects";
import { useUserMe } from "@/hooks/use-user-me";
import { getCurrentUserId } from "@/lib/auth-client";
import { getNodeFlowRoute, ROUTES } from "@/lib/routes";
import { createVideoStarter, parseVideoStarter } from "@/lib/video-starters";
import { canUseVideoWorkspace } from "@/lib/video-workspace";

export function NodeFlowNewPage() {
  const { t } = useTranslation("nodeFlow");
  const navigate = useNavigate();
  const [params] = useSearchParams();
  const starter = parseVideoStarter(params.get("starter"));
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
    const copy = starter
      ? {
          title: t(`showcase.starters.${starter}.title`),
          text: t(`showcase.starters.${starter}.text`),
          first: t(`showcase.starters.${starter}.first`),
          second: t(`showcase.starters.${starter}.second`),
          firstPrompt: t(`showcase.starters.${starter}.firstPrompt`),
          secondPrompt: t(`showcase.starters.${starter}.secondPrompt`),
        }
      : undefined;
    const document =
      starter && copy
        ? createVideoStarter(starter, copy, env.VITE_SELF_HOST_MODE)
        : createNodeFlowDocument();
    try {
      const project = await mutateAsync({
        name: copy?.title ?? t("title"),
        isPublic: false,
        canvasData: document,
      });
      if (mounted.current && getCurrentUserId() === ownerId)
        navigate(getNodeFlowRoute(project.id), { replace: true });
    } catch {
      /* The mutation exposes the error for retry. */
    }
  }, [mutateAsync, navigate, ownerId, t, starter]);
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
