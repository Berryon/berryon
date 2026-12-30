import { ArrowLeftIcon } from "@phosphor-icons/react";
import type { NodeFlowDocument } from "@repo/shared";
import { useEffect, useRef } from "react";
import { useTranslation } from "react-i18next";
import { AgentIcon } from "@/components/canvas/agent-icon";
import { useAgentPanelWidth } from "@/components/canvas/agent-panel-frame";
import { ProjectBalance } from "@/components/canvas/canvas-project-menu-frame";
import { useConfirm } from "@/components/common/dialogs";
import { Button } from "@/components/ui/button";
import { OverlayLayer } from "@/components/ui/overlay-layer";
import { uploadNodeFlowAudioAsset } from "@/lib/node-flow-audio-upload";
import type { useNodeFlowEditor } from "@/pages/node-flow/use-node-flow-editor";
import type { AgentPanelSide } from "@/stores/agent-panel-layout";
import { useAgentStore } from "@/stores/use-agent-store";
import type { RemakeShot } from "./film-editor-live";
import { type FilmEditorRequest, NodeFlowTimeline } from "./timeline";
import type { RequestFilmVoice } from "./timeline-voiceover";
import { useFilmCompact } from "./use-film-compact";
import { useFilmLayer } from "./use-film-layer";

const LAYER = 190;

export interface NodeFlowFilmEditorProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  document: NodeFlowDocument;
  editor: Pick<
    ReturnType<typeof useNodeFlowEditor>,
    "commit" | "undo" | "redo" | "canUndo" | "canRedo"
  >;
  ownerId: string | null;
  locked: boolean;
  name?: string;
  projectId?: string;
  agentOpen?: boolean;
  agentSide?: AgentPanelSide;
  agentWorking?: boolean;
  onOpenAgent?: () => void;
  onSelectedShotChange?: (nodeId: string | undefined) => void;
  onRequestVoice?: RequestFilmVoice;
  onRemakeShot?: RemakeShot;
  failedVoiceIds?: ReadonlySet<string>;
  request?: FilmEditorRequest;
  onRequestHandled?: () => void;
}

export function FilmAgentHeader({ onBack }: { onBack: () => void }) {
  const { t } = useTranslation("nodeFlow");
  return (
    <div className="flex h-10 min-w-0 flex-1 items-center justify-between gap-2">
      <Button
        type="button"
        variant="ghost"
        size="sm"
        data-film-back
        className="h-8 min-w-0 rounded-full px-2.5 text-foreground"
        onClick={onBack}
      >
        <ArrowLeftIcon className="text-muted-foreground" />
        <span className="truncate">{t("timeline.canvas")}</span>
      </Button>
      <ProjectBalance compact />
    </div>
  );
}

export function NodeFlowFilmEditor(props: NodeFlowFilmEditorProps) {
  const { open, onOpenChange } = props;
  const layer = useRef<HTMLElement>(null);
  const closeInspector = useRef<(() => void) | null>(null);
  useFilmLayer(open, {
    layer,
    onEscape: () => {
      if (closeInspector.current) closeInspector.current();
      else onOpenChange(false);
    },
  });
  if (!open) return null;
  return <FilmLayer {...props} layer={layer} closeInspector={closeInspector} />;
}

function FilmLayer({
  onOpenChange,
  document,
  editor,
  ownerId,
  locked,
  name,
  projectId,
  agentOpen = false,
  agentSide = "left",
  agentWorking = false,
  onOpenAgent,
  onSelectedShotChange,
  onRequestVoice,
  onRemakeShot,
  failedVoiceIds,
  request,
  onRequestHandled,
  layer,
  closeInspector,
}: NodeFlowFilmEditorProps & {
  layer: React.RefObject<HTMLElement | null>;
  closeInspector: React.RefObject<(() => void) | null>;
}) {
  const { t } = useTranslation(["nodeFlow", "canvas"]);
  const confirm = useConfirm();
  const agentWidth = useAgentPanelWidth();
  const compact = useFilmCompact(agentOpen ? agentWidth : 0);
  useEffect(() => {
    const { isMaximized, setMaximized } = useAgentStore.getState();
    if (isMaximized) setMaximized(false);
  }, []);
  const close = () => onOpenChange(false);
  const backInPanel = agentOpen && agentSide === "left";
  const openAgent = !agentOpen && onOpenAgent && (
    <Button
      type="button"
      variant="ghost"
      size="sm"
      data-film-open-agent
      className="h-8 shrink-0 rounded-full px-2.5 text-xs"
      aria-label={t("canvas:chat.openAssistant")}
      title={t("canvas:chat.openAssistant")}
      onClick={onOpenAgent}
    >
      <AgentIcon working={agentWorking} className="size-4" />
      <span className="hidden sm:inline">Agent</span>
    </Button>
  );
  return (
    <OverlayLayer.Provider value={LAYER}>
      <section
        ref={layer}
        aria-label={t("timeline.film")}
        data-film-layer
        style={{ zIndex: LAYER }}
        className="dark absolute inset-y-0 left-[var(--agent-dock-inset,0px)] right-[var(--agent-right-dock-inset,0px)] overflow-hidden overscroll-contain bg-background text-foreground"
      >
        <NodeFlowTimeline
          key={JSON.stringify([ownerId, projectId])}
          closeInspector={closeInspector}
          compact={compact}
          name={name}
          locked={locked}
          history={editor}
          document={document}
          onChange={(next) => editor.commit(() => next)}
          onCommit={editor.commit}
          onUploadAudio={ownerId ? (file) => uploadNodeFlowAudioAsset(file) : undefined}
          onClose={close}
          onSelectedShotChange={onSelectedShotChange}
          onRequestVoice={onRequestVoice}
          onRemakeShot={onRemakeShot}
          failedVoiceIds={failedVoiceIds}
          request={request}
          onRequestHandled={onRequestHandled}
          confirmPendingExport={(count) =>
            confirm({
              title: t("timeline.pendingAudio", { count }),
              description: t("timeline.pendingAudioHint"),
              confirmText: t("timeline.exportAnyway"),
              cancelText: t("cancel"),
            })
          }
          headerStart={
            <>
              {!backInPanel && (
                <Button
                  type="button"
                  variant="ghost"
                  size="icon"
                  data-film-close
                  className="size-8 rounded-full"
                  aria-label={t("timeline.backCanvas")}
                  title={t("timeline.backCanvas")}
                  onClick={close}
                >
                  <ArrowLeftIcon />
                </Button>
              )}
              {agentSide === "left" && openAgent}
            </>
          }
          headerEnd={agentSide === "right" && openAgent}
        />
      </section>
    </OverlayLayer.Provider>
  );
}
