import { ArrowLeftIcon, DownloadSimpleIcon } from "@phosphor-icons/react";
import { type ReactNode, type RefObject, useEffect, useId, useLayoutEffect, useRef } from "react";
import { useTranslation } from "react-i18next";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent } from "@/components/ui/dialog";
import { downloadFileWithFallback } from "@/lib/download-utils";

/** The slice of a tldraw editor the shell needs; absent outside the design canvas. */
export interface PreviewEditor {
  menus: { addOpenMenu: (id: string) => unknown; deleteOpenMenu: (id: string) => unknown };
  getContainer: () => HTMLElement;
}
export function MediaPreviewShell({
  editor,
  label,
  src,
  onClose,
  returnFocusTo,
  focusRef,
  toolbar,
  downloadable = true,
  children,
}: {
  /** Omit when the preview is shown outside the tldraw canvas (e.g. the node canvas). */
  editor?: PreviewEditor;
  label: string;
  src: string;
  onClose: () => void;
  returnFocusTo?: HTMLElement | null;
  focusRef?: RefObject<HTMLElement | null>;
  toolbar?: ReactNode;
  downloadable?: boolean;
  children?: ReactNode;
}) {
  const { t } = useTranslation("canvas");
  const menuId = `berryon-media-preview-${useId()}`;
  const contentRef = useRef<HTMLDivElement>(null);
  const closer = useRef(onClose);
  closer.current = onClose;
  useLayoutEffect(() => {
    if (!editor) return;
    editor.menus.addOpenMenu(menuId);
    return () => {
      editor.menus.deleteOpenMenu(menuId);
    };
  }, [editor, menuId]);
  useEffect(() => {
    const content = contentRef.current;
    if (!content) return;
    const wheel = (event: WheelEvent) => {
      if (event.deltaX) event.preventDefault();
      event.stopPropagation();
    };
    const handleEscape = (event: KeyboardEvent) => {
      if (
        event.key !== "Escape" ||
        !document.fullscreenElement ||
        !content.contains(document.fullscreenElement)
      )
        return;
      event.preventDefault();
      event.stopImmediatePropagation();
      void document.exitFullscreen().catch(() => {});
    };
    content.addEventListener("wheel", wheel, { passive: false });
    window.addEventListener("keydown", handleEscape, true);
    return () => {
      content.removeEventListener("wheel", wheel);
      window.removeEventListener("keydown", handleEscape, true);
    };
  }, []);
  const close = () => {
    if (document.fullscreenElement && contentRef.current?.contains(document.fullscreenElement)) {
      void document.exitFullscreen().catch(() => {});
    }
    closer.current();
  };
  const stop = (event: { stopPropagation: () => void }) => event.stopPropagation();
  return (
    <Dialog
      open
      onOpenChange={(open) => {
        if (!open) close();
      }}
    >
      <DialogContent
        ref={contentRef}
        hideCloseButton
        srTitle={label || t("imagePreview.open")}
        srDescription={t("mediaPreview.description")}
        style={{ zIndex: 500 }}
        className="dark left-0 top-0 flex h-dvh w-dvw max-w-none translate-x-0 translate-y-0 flex-col gap-0 overflow-hidden overscroll-contain rounded-none border-0 bg-background p-0 text-foreground sm:max-w-none sm:rounded-none"
        onOpenAutoFocus={(event) => {
          if (focusRef?.current) {
            event.preventDefault();
            focusRef.current.focus();
          }
        }}
        onCloseAutoFocus={(event) => {
          event.preventDefault();
          if (returnFocusTo?.isConnected) returnFocusTo.focus();
          else editor?.getContainer().focus();
        }}
        onKeyDown={stop}
        onKeyUp={stop}
        onPointerDown={stop}
        onPointerUp={stop}
        onPointerMove={stop}
        onClick={stop}
        onEscapeKeyDown={(event) => {
          if (
            document.fullscreenElement &&
            contentRef.current?.contains(document.fullscreenElement)
          ) {
            event.preventDefault();
            void document.exitFullscreen().catch(() => {});
          }
        }}
      >
        <header className="z-10 flex min-h-14 shrink-0 flex-wrap items-center gap-2 border-b border-border px-3 py-2">
          <Button
            variant="ghost"
            size="icon"
            onClick={close}
            aria-label={t("mediaPreview.back")}
            title={t("mediaPreview.back")}
          >
            <ArrowLeftIcon />
          </Button>
          <span className="min-w-0 flex-1 truncate text-sm font-medium">{label}</span>
          {toolbar}
          {downloadable && (
            <Button
              variant="ghost"
              size="icon"
              aria-label={t("mediaPreview.download")}
              title={t("mediaPreview.download")}
              onClick={() => void downloadFileWithFallback(src, label || "media")}
            >
              <DownloadSimpleIcon />
            </Button>
          )}
        </header>
        {children}
      </DialogContent>
    </Dialog>
  );
}
