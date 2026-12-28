import { CheckIcon, CopyIcon } from "@phosphor-icons/react";
import { getImageModelConfig, getVideoModelConfig, type NodeFlowNode } from "@repo/shared";
import { useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import { ImagePreviewView } from "@/components/canvas/image-preview-view";
import { VideoPreviewView } from "@/components/canvas/video-preview-view";
import { Button } from "@/components/ui/button";
import { useGenerationTaskCreatedAt } from "@/hooks/use-flow-history";
import { formatHistoryDateTime } from "@/lib/node-flow-history-insert";
import { getNodeFlowDisplayMedia } from "@/lib/node-flow-result-preview";
import { useNodeFlowUI } from "./context";
import { getNodeFlowPreviewApplyAction } from "./media-preview-actions";

/** Mounts with the open dialog only, so a closed preview never looks the task up. */
export function NodeFlowTaskCreatedAt({ taskId }: { taskId: string | null | undefined }) {
  const { i18n } = useTranslation("nodeFlow");
  const createdAt = useGenerationTaskCreatedAt(taskId);
  return createdAt ? formatHistoryDateTime(createdAt, i18n.resolvedLanguage ?? i18n.language) : "";
}

export function NodeFlowMediaPreview({
  node,
  open,
  onOpenChange,
}: {
  node: NodeFlowNode;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  return open ? <OpenPreview node={node} onClose={() => onOpenChange(false)} /> : null;
}

/** Double-click leaves focus on the page, so closing returns to the node itself. */
function findOpener(nodeId: string) {
  const { activeElement } = document;
  if (activeElement instanceof HTMLElement && activeElement !== document.body) return activeElement;
  return document.querySelector<HTMLElement>(`.react-flow__node[data-id="${CSS.escape(nodeId)}"]`);
}

/** The design canvas viewer, plus what only a generated node knows. */
function OpenPreview({ node, onClose }: { node: NodeFlowNode; onClose: () => void }) {
  const { t } = useTranslation("nodeFlow");
  const ui = useNodeFlowUI();
  const [opener] = useState(() => findOpener(node.id));
  const shown = ui.previewDocument ?? ui.document;
  const media = getNodeFlowDisplayMedia(shown, node);
  const [appliedId, setAppliedId] = useState<string | null>(null);
  const applied = !!media && appliedId === media.id;
  const apply = getNodeFlowPreviewApplyAction(ui.document, node, ui.disabled, ui.onApplyResult);
  useEffect(() => {
    if (!appliedId) return;
    const timer = setTimeout(() => setAppliedId(null), 2500);
    return () => clearTimeout(timer);
  }, [appliedId]);
  if (!media) return null;
  const title = node.title || t(`media.${node.type}`);
  const runId = node.resultPreview?.runId ?? node.origin?.runId;
  const origin = shown.runs.find((run) => run.id === runId);
  let model = "";
  if (origin) {
    const { request } = origin;
    if (request.kind === "video-edit") model = t(`videoTools.${request.input.tool}`);
    else if (request.kind === "image-edit") model = t(`aiEdit.${request.operation}`);
    else if (request.kind === "image") model = getImageModelConfig(request.input.model).name;
    else model = getVideoModelConfig(request.input.model).name;
  }
  const actions = (
    <div className="flex items-center gap-3">
      <p className="hidden items-center gap-3 text-muted-foreground text-xs lg:flex">
        {media.width && media.height && (
          <span className="tabular-nums">{`${media.width} × ${media.height}`}</span>
        )}
        {model && <span>{model}</span>}
        {origin?.taskId && (
          <span>
            <NodeFlowTaskCreatedAt taskId={origin.taskId} />
          </span>
        )}
      </p>
      {(apply || applied) && (
        <Button
          type="button"
          variant="secondary"
          size="sm"
          disabled={!apply || applied}
          onClick={() => {
            if (apply?.()) setAppliedId(media.id);
          }}
        >
          {applied ? <CheckIcon aria-hidden /> : <CopyIcon aria-hidden />}
          <span aria-live="polite">{t(applied ? "p1.preview.applied" : "p1.preview.apply")}</span>
        </Button>
      )}
    </div>
  );
  if (node.type === "video")
    return (
      <VideoPreviewView
        src={media.url}
        label={title}
        durationHint={media.duration}
        returnFocusTo={opener}
        onClose={onClose}
        actions={actions}
      />
    );
  return (
    <ImagePreviewView
      src={media.url}
      alt={title}
      returnFocusTo={opener}
      onClose={onClose}
      actions={actions}
    />
  );
}
