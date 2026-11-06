import { XIcon } from "@phosphor-icons/react";
import { useEffect, useId, useLayoutEffect, useRef } from "react";
import { useTranslation } from "react-i18next";
import { useEditor } from "tldraw";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent } from "@/components/ui/dialog";
import { CanvasVideoPlayer } from "./canvas-video-player";

interface VideoPreviewDialogProps {
  src: string;
  poster?: string | null;
  label: string;
  durationHint?: number;
  onClose: () => void;
}

export function VideoPreviewDialog({
  src,
  poster,
  label,
  durationHint,
  onClose,
}: VideoPreviewDialogProps) {
  const editor = useEditor();
  const { t } = useTranslation("canvas");
  const menuId = `berryon-video-preview-${useId()}`;
  const playerRef = useRef<HTMLElement | null>(null);

  useLayoutEffect(() => {
    // Native tldraw shortcuts run before React's portal event handlers.
    editor.menus.addOpenMenu(menuId);
    return () => {
      editor.menus.deleteOpenMenu(menuId);
    };
  }, [editor, menuId]);

  useEffect(() => {
    const handleEscape = (event: KeyboardEvent) => {
      if (event.key !== "Escape") return;
      event.preventDefault();
      event.stopPropagation();
      event.stopImmediatePropagation();
      onClose();
    };
    window.addEventListener("keydown", handleEscape, { capture: true });
    return () => window.removeEventListener("keydown", handleEscape, { capture: true });
  }, [onClose]);

  const title = label || t("videoPreview.open");

  return (
    <Dialog
      open
      onOpenChange={(open) => {
        if (!open) onClose();
      }}
    >
      <DialogContent
        hideCloseButton
        srTitle={title}
        srDescription={t("videoPreview.description")}
        style={{ zIndex: 500 }}
        className="dark left-0 top-0 flex h-dvh w-dvw max-w-none translate-x-0 translate-y-0 flex-col gap-0 overflow-hidden overscroll-contain rounded-none border-0 bg-background p-0 text-foreground sm:max-w-none sm:rounded-none"
        onOpenAutoFocus={(event) => {
          event.preventDefault();
          playerRef.current?.focus();
        }}
        onCloseAutoFocus={(event) => {
          event.preventDefault();
          editor.getContainer().focus();
        }}
        onKeyDown={(event) => event.stopPropagation()}
        onPointerDown={(event) => event.stopPropagation()}
        onEscapeKeyDown={(event) => {
          event.preventDefault();
          onClose();
        }}
      >
        <header className="z-10 flex shrink-0 items-center justify-between gap-3 border-b border-border px-3 py-2">
          <span className="min-w-0 truncate text-sm font-medium">{title}</span>
          <Button
            variant="ghost"
            size="icon"
            aria-label={t("videoPreview.close")}
            title={t("videoPreview.close")}
            onClick={onClose}
          >
            <XIcon />
          </Button>
        </header>
        <div className="flex min-h-0 flex-1 items-center justify-center bg-black p-3 sm:p-6">
          <CanvasVideoPlayer
            variant="preview"
            focusRef={playerRef}
            src={src}
            poster={poster}
            label={title}
            durationHint={durationHint}
            className="h-full w-full"
          />
        </div>
      </DialogContent>
    </Dialog>
  );
}
