import type { NodeFlowDocument } from "@repo/shared";
import { useRef } from "react";
import { useTranslation } from "react-i18next";
import { Dialog, DialogContent } from "@/components/ui/dialog";
import { uploadNodeFlowAudioAsset } from "@/lib/node-flow-audio-upload";
import type { useNodeFlowEditor } from "@/pages/node-flow/use-node-flow-editor";
import { NodeFlowTimeline } from "./timeline";

export interface NodeFlowFilmEditorProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  document: NodeFlowDocument;
  editor: ReturnType<typeof useNodeFlowEditor>;
  ownerId: string | null;
  locked: boolean;
  name?: string;
  projectId?: string;
}

export function NodeFlowFilmEditor({
  open,
  onOpenChange,
  document,
  editor,
  ownerId,
  locked,
  name,
  projectId,
}: NodeFlowFilmEditorProps) {
  const { t } = useTranslation("nodeFlow");
  const closeInspector = useRef<(() => void) | null>(null);
  const opener = useRef<HTMLElement | null>(null);
  const stop = (event: { stopPropagation: () => void }) => event.stopPropagation();
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent
        hideCloseButton
        srTitle={t("timeline.film")}
        aria-describedby={undefined}
        style={{ zIndex: 500 }}
        className="dark left-0 top-0 flex h-dvh w-dvw max-w-none translate-x-0 translate-y-0 flex-col gap-0 overflow-hidden overscroll-contain rounded-none border-0 bg-background p-0 text-foreground motion-reduce:animate-none"
        onOpenAutoFocus={(event) => {
          opener.current = window.document.activeElement as HTMLElement;
          event.preventDefault();
          (event.target as HTMLElement)
            .querySelector<HTMLElement>("[data-film-workspace]")
            ?.focus();
        }}
        onCloseAutoFocus={(event) => {
          if (opener.current?.isConnected) {
            event.preventDefault();
            opener.current.focus({ preventScroll: true });
          }
        }}
        onKeyDown={stop}
        onKeyUp={stop}
        onPointerDown={stop}
        onPointerUp={stop}
        onClick={stop}
        onWheel={stop}
        onEscapeKeyDown={(event) => {
          if (event.repeat || closeInspector.current) {
            event.preventDefault();
            if (!event.repeat) closeInspector.current?.();
          }
        }}
      >
        <NodeFlowTimeline
          key={JSON.stringify([ownerId, projectId])}
          closeInspector={closeInspector}
          name={name}
          locked={locked}
          history={editor}
          document={document}
          onChange={(next) => editor.commit(() => next)}
          onCommit={editor.commit}
          onUploadAudio={ownerId ? (file) => uploadNodeFlowAudioAsset(file) : undefined}
          onClose={() => onOpenChange(false)}
        />
      </DialogContent>
    </Dialog>
  );
}
