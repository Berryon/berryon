import { ArrowsOutSimpleIcon, DownloadSimpleIcon } from "@phosphor-icons/react";
import type { NodeFlowMedia, NodeFlowNode } from "@repo/shared";
import { useMemo } from "react";
import { useTranslation } from "react-i18next";
import { FloatingToolbarButton } from "@/components/canvas/floating-surface";
import { downloadFileWithFallback } from "@/lib/download-utils";
import { SelectionFrame } from "./selected-node-frame";

export function NodeFlowPreviewedNode({
  node,
  media,
  onPreview,
}: {
  node: NodeFlowNode;
  media: NodeFlowMedia;
  onPreview: () => void;
}) {
  const { t } = useTranslation("nodeFlow");
  return (
    <SelectionFrame
      nodeIds={useMemo(() => [node.id], [node.id])}
      label={t(node.type === "video" ? "selected.videoActions" : "selected.imageActions")}
      toolbar={
        <>
          <FloatingToolbarButton
            label={t("media.preview")}
            icon={<ArrowsOutSimpleIcon className="h-4 w-4" />}
            onClick={onPreview}
          />
          <FloatingToolbarButton
            label={t("p1.tools.download")}
            icon={<DownloadSimpleIcon className="h-4 w-4" />}
            onClick={() => void downloadFileWithFallback(media.url, node.title || node.id)}
          />
          <span className="px-2 text-muted-foreground text-xs">{t("status.editAfterRun")}</span>
        </>
      }
    />
  );
}
