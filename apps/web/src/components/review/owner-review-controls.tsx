import { ShareNetworkIcon } from "@phosphor-icons/react";
import { useCallback, useState } from "react";
import { useTranslation } from "react-i18next";
import { Button } from "@/components/ui/button";
import { useProjectReview } from "@/hooks/use-project-review";
import { useAgentStore } from "@/stores/use-agent-store";
import { ReviewCommentControls } from "./review-comments";
import { getReviewCamera, ReviewPresenceAvatars } from "./review-presence";
import { ShareDialog } from "./share-dialog";

export function OwnerReviewControls({ projectId }: { projectId: string }) {
  const { t } = useTranslation("review");
  const editor = useAgentStore((state) => state.editorRef);
  const [shareOpen, setShareOpen] = useState(false);
  const getCamera = useCallback(() => getReviewCamera(editor), [editor]);
  const review = useProjectReview({ projectId }, getCamera);
  return (
    <>
      <ReviewPresenceAvatars
        presence={review.connection === "connected" ? (review.data?.presence ?? []) : []}
      />
      <ReviewCommentControls projectId={projectId} review={review} editor={editor} />
      <Button
        size="sm"
        className="h-10 rounded-full px-3"
        aria-label={t("share")}
        onClick={() => setShareOpen(true)}
      >
        <ShareNetworkIcon />
        <span className="hidden lg:inline">{t("share")}</span>
      </Button>
      <ShareDialog projectId={projectId} open={shareOpen} onOpenChange={setShareOpen} />
    </>
  );
}
