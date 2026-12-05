import { ArrowLeftIcon } from "@phosphor-icons/react";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { Link, useLocation, useNavigate, useParams, useSearchParams } from "react-router";
import type { Editor } from "tldraw";
import { ReviewCanvas } from "@/components/review/review-canvas";
import { ReviewCommentControls } from "@/components/review/review-comments";
import {
  ReviewPresenceAvatars,
  ReviewPresenceCursors,
  useReviewCamera,
  useReviewFollow,
  useReviewViewport,
} from "@/components/review/review-presence";
import { Button } from "@/components/ui/button";
import { useProjectReview } from "@/hooks/use-project-review";
import { authClient, useSession } from "@/lib/auth-client";
import { getCanvasRoute, ROUTES } from "@/lib/routes";

export function ReviewPage() {
  const { projectId = "" } = useParams();
  const [params] = useSearchParams();
  // Remount private state when moving between projects or access links.
  return (
    <ReviewProject
      key={`${projectId}:${params.get("token") ?? ""}`}
      projectId={projectId}
      token={params.get("token") ?? undefined}
    />
  );
}
function ReviewProject({ projectId, token }: { projectId: string; token?: string }) {
  const { t } = useTranslation("review");
  const location = useLocation();
  const navigate = useNavigate();
  const [editor, setEditor] = useState<Editor | null>(null);
  const getCamera = useReviewCamera(editor);
  const review = useProjectReview({ projectId, token }, getCamera);
  const { data: session } = useSession();
  const [loginFailed, setLoginFailed] = useState(false);
  const [switchingAccount, setSwitchingAccount] = useState(false);
  const login = async () => {
    setSwitchingAccount(true);
    setLoginFailed(false);
    try {
      if (session) {
        const result = await authClient.signOut();
        if (result.error) throw new Error(result.error.message);
      }
      navigate(ROUTES.LOGIN, { state: { from: location } });
    } catch {
      setLoginFailed(true);
    } finally {
      setSwitchingAccount(false);
    }
  };
  const presence = review.connection === "connected" ? (review.data?.presence ?? []) : [];
  const viewerId = review.data?.viewer.id ?? null;
  const follow = useReviewFollow(
    editor,
    review.data?.presence ?? [],
    review.connection === "connected",
  );
  const content = review.data?.document;
  useReviewViewport(editor, projectId, review.data?.revision);
  return (
    <main className="fixed inset-0 overflow-hidden bg-background text-foreground">
      {content && review.connection !== "ended" && (
        <ReviewCanvas
          document={content}
          revision={review.data?.revision ?? ""}
          onEditor={setEditor}
        />
      )}
      <header className="pointer-events-none fixed inset-x-3 top-3 z-300 flex min-w-0 items-center justify-between gap-2 sm:inset-x-6 sm:top-6">
        <div className="pointer-events-auto flex min-w-0 items-center gap-2 rounded-full border border-border bg-popover/90 p-1 pr-3 backdrop-blur-md">
          <Button variant="ghost" size="icon" asChild>
            <Link to={ROUTES.HOME} aria-label={t("back")}>
              <ArrowLeftIcon />
            </Link>
          </Button>
          <div className="min-w-0">
            <p className="max-w-48 truncate text-sm font-medium">
              {review.data?.project.name ?? t("title")}
            </p>
            <p className="text-xs text-muted-foreground">{t("viewOnly")}</p>
          </div>
        </div>
        <div className="pointer-events-auto flex shrink-0 items-center gap-2">
          <ReviewPresenceAvatars
            presence={presence}
            viewerId={viewerId}
            connectionId={review.connectionId}
          />
          {review.data && !review.data.viewer.isOwner && (
            <Button
              size="sm"
              variant="outline"
              className="h-10 rounded-full bg-popover/90"
              disabled={!follow.owner}
              onClick={follow.toggle}
            >
              {t(follow.following ? "stopFollowing" : "follow")}
            </Button>
          )}
          <ReviewCommentControls
            projectId={projectId}
            review={review}
            editor={editor}
            onLocate={follow.stop}
          />
          {review.data?.viewer.isOwner && (
            <Button size="sm" asChild>
              <Link to={getCanvasRoute(projectId)}>{t("backToEdit")}</Link>
            </Button>
          )}
        </div>
      </header>
      <ReviewPresenceCursors
        editor={review.connection === "ended" ? null : editor}
        presence={presence}
        viewerId={viewerId}
        connectionId={review.connectionId}
      />
      {(review.connection !== "connected" || follow.following || follow.ownerLeft) && (
        <div
          role="status"
          className="pointer-events-none fixed bottom-6 left-1/2 z-300 max-w-[90vw] -translate-x-1/2 rounded-xl bg-popover/90 px-4 py-2 text-center text-sm"
        >
          {review.connection === "loading" && t("loading")}
          {review.connection === "disconnected" && t("disconnected")}
          {follow.ownerLeft && review.connection === "connected" && t("ownerOffline")}
          {follow.following && t("following", { name: follow.owner?.user?.name ?? "" })}
        </div>
      )}
      {review.connection === "ended" && (
        <section className="absolute inset-0 flex flex-col items-center justify-center gap-4 p-6 text-center">
          <h1 className="text-xl font-medium">{t("accessEnded")}</h1>
          <p className="text-sm text-muted-foreground">{t("accessEndedHint")}</p>
          <Button disabled={switchingAccount} onClick={() => void login()}>
            {t(session ? "switchAccount" : "signIn")}
          </Button>
          {loginFailed && (
            <p role="alert" className="text-sm text-destructive">
              {t("actionFailed")}
            </p>
          )}
        </section>
      )}
    </main>
  );
}
