import { DownloadSimpleIcon, ShareNetworkIcon } from "@phosphor-icons/react";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { env } from "@/env";
import { useProjectReview } from "@/hooks/use-project-review";
import { CANVAS_JSON_EXPORT_MESSAGES, exportCanvasJson } from "@/lib/canvas-json-export";
import { useAgentStore } from "@/stores/use-agent-store";
import { ReviewCommentControls } from "./review-comments";
import { ReviewPresenceAvatars, ReviewPresenceCursors, useReviewCamera } from "./review-presence";
import { ShareDialog } from "./share-dialog";

export function OwnerReviewControls({
  projectId,
  onPublishToExplore,
  desktopMode = env.VITE_DESKTOP_MODE,
}: {
  projectId: string;
  onPublishToExplore?: () => void;
  desktopMode?: boolean;
}) {
  const { t } = useTranslation(["review", "canvas"]);
  const editor = useAgentStore((state) => state.editorRef);
  const [shareOpen, setShareOpen] = useState(false);
  const getCamera = useReviewCamera(editor);
  const review = useProjectReview({ projectId, includeDocument: false }, getCamera);
  const presence = review.connection === "connected" ? (review.data?.presence ?? []) : [];
  const viewerId = review.data?.viewer.id ?? null;
  const handleExport = () => {
    const result = exportCanvasJson(editor, projectId);
    const notify = { success: toast.success, unavailable: toast.info, failed: toast.error }[result];
    notify(t(CANVAS_JSON_EXPORT_MESSAGES[result]));
  };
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
      {desktopMode ? (
        <Button
          size="sm"
          className="h-10 rounded-full px-3"
          aria-label={t("canvas:shortcutsMenus.exportCanvasJson")}
          title={t("canvas:shortcutsMenus.exportCanvasJson")}
          disabled={!editor}
          onClick={handleExport}
        >
          <DownloadSimpleIcon />
          <span className="hidden lg:inline">{t("export")}</span>
        </Button>
      ) : (
        <>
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
      )}
    </>
  );
}
