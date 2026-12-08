import { ShareNetworkIcon } from "@phosphor-icons/react";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { Button } from "@/components/ui/button";
import { useProjectReview } from "@/hooks/use-project-review";
import { useAgentStore } from "@/stores/use-agent-store";
import { ReviewCommentControls } from "./review-comments";
import { ReviewPresenceAvatars, ReviewPresenceCursors, useReviewCamera } from "./review-presence";
import { ShareDialog } from "./share-dialog";

export function OwnerReviewControls({
  projectId,
  onPublishToExplore,
}: {
  projectId: string;
  onPublishToExplore?: () => void;
}) {
  const { t } = useTranslation("review");
  const editor = useAgentStore((state) => state.editorRef);
  const [shareOpen, setShareOpen] = useState(false);
  const getCamera = useReviewCamera(editor);
  const review = useProjectReview({ projectId }, getCamera);
  const presence = review.connection === "connected" ? (review.data?.presence ?? []) : [];
  const viewerId = review.data?.viewer.id ?? null;
  return (
    <>
      <ReviewPresenceAvatars
        presence={presence}
        viewerId={viewerId}
        connectionId={review.connectionId}
      />
      <ReviewPresenceCursors
        editor={editor}
        presence={presence}
        viewerId={viewerId}
        connectionId={review.connectionId}
      />
      <ReviewCommentControls
        projectId={projectId}
        review={review}
        editor={editor}
        canvasCommentTool
      />
      <Button
        size="sm"
        className="h-10 rounded-full px-3"
        aria-label={t("share")}
        onClick={() => setShareOpen(true)}
      >
        <ShareNetworkIcon />
        <span className="hidden lg:inline">{t("share")}</span>
      </Button>
      <ShareDialog
        projectId={projectId}
        open={shareOpen}
        onOpenChange={setShareOpen}
        onPublishToExplore={onPublishToExplore}
      />
    </>
  );
}
