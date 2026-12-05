import { CopyIcon, DotsThreeIcon, DownloadIcon, PenIcon, TrashIcon } from "@phosphor-icons/react";
import { type ReactNode, useCallback, useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { useTranslation } from "react-i18next";
import { toast } from "sonner";
import { stopEventPropagation, type TLShape, type TLShapeId, useEditor, useReadonly } from "tldraw";
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { duplicateShapesWithOffset } from "@/lib/canvas-duplicate";
import { isComposingKey } from "@/lib/ime-keyboard";
import { cn } from "@/lib/utils";

/**
 * Wraps interactive areas inside custom shapes (buttons, inputs, selectors).
 * Stops pointer events from reaching tldraw so clicks/drags inside this zone
 * don't trigger canvas selection or panning. Also blocks keyboard propagation
 * to prevent tldraw shortcuts while typing.
 *
 * Everything NOT wrapped in InteractiveZone will let events bubble to tldraw
 * normally, so selection and drag work as expected.
 */
export function InteractiveZone({
  children,
  className,
  style,
  enabled = true,
}: {
  children: ReactNode;
  className?: string;
  style?: React.CSSProperties;
  enabled?: boolean;
}) {
  return (
    <div
      className={className}
      style={style}
      data-interactive-zone=""
      onPointerDown={enabled ? stopEventPropagation : undefined}
      onKeyDown={enabled ? (e) => e.stopPropagation() : undefined}
    >
      {children}
    </div>
  );
}

export interface DownloadableMedia {
  url: string;
  label: string;
  filename: string;
}

interface ShapeContainerProps {
  shapeId: TLShapeId;
  shapeType: string;
  icon: ReactNode;
  title: string;
  titlePlaceholder?: string;
  /** The shape prop key that stores the title (e.g. "title" or "name") */
  titlePropKey?: string;
  width: number;
  height: number;
  className?: string;
  children: ReactNode;
  /** Downloadable media items shown in the dropdown menu */
  downloads?: DownloadableMedia[];
}

export function ShapeContainer({
  shapeId,
  shapeType,
  icon,
  title,
  titlePlaceholder,
  titlePropKey = "title",
  width,
  height,
  className,
  children,
  downloads,
}: ShapeContainerProps) {
  const editor = useEditor();
  const isReadonly = useReadonly();
  const { t } = useTranslation("canvas");
  const [menuOpen, setMenuOpen] = useState(false);
  const [renameOpen, setRenameOpen] = useState(false);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const resolvedTitlePlaceholder = titlePlaceholder ?? t("shapeMenu.unnamed");

  const handleDuplicate = useCallback(() => {
    if (isReadonly) return;
    duplicateShapesWithOffset(editor, [shapeId]);
  }, [editor, isReadonly, shapeId]);

  const handleDelete = useCallback(() => {
    if (isReadonly) return;
    editor.deleteShapes([shapeId]);
  }, [editor, isReadonly, shapeId]);

  const handleRename = useCallback(
    (newTitle: string) => {
      if (isReadonly) return;
      editor.updateShape({
        id: shapeId,
        type: shapeType as TLShape["type"],
        props: { [titlePropKey]: newTitle },
      });
    },
    [editor, isReadonly, shapeId, shapeType, titlePropKey],
  );

  const handleDownload = useCallback(
    async (media: DownloadableMedia) => {
      if (isReadonly) return;
      try {
        const res = await fetch(media.url);
        const blob = await res.blob();
        const link = document.createElement("a");
        link.href = URL.createObjectURL(blob);
        link.download = media.filename;
        document.body.appendChild(link);
        link.click();
        document.body.removeChild(link);
        URL.revokeObjectURL(link.href);
      } catch {
        toast.error(t("shapeMenu.downloadFailed"));
      }
    },
    [isReadonly, t],
  );

  return (
    <div
      style={{ width, height, pointerEvents: "all" }}
      className={cn(
        "tl-shape-content flex flex-col overflow-hidden rounded-xl border border-border shadow-xs",
        className,
      )}
    >
      {/* Header */}
      <div className="flex items-center gap-2 border-b border-border px-3 py-2">
        <div className="shrink-0">{icon}</div>
        <span className="flex-1 truncate text-xs font-semibold text-foreground">
          {title || resolvedTitlePlaceholder}
        </span>
        {!isReadonly && (
          <InteractiveZone>
            <button
              ref={triggerRef}
              type="button"
              onClick={() => setMenuOpen((v) => !v)}
              className="rounded p-0.5 text-muted-foreground hover:bg-muted hover:text-muted-foreground"
            >
              <DotsThreeIcon className="h-3.5 w-3.5" />
            </button>
          </InteractiveZone>
        )}
      </div>

      {/* Body */}
      {children}

      {/* Portal dropdown and dialog to document.body to escape tldraw transform */}
      {!isReadonly &&
        createPortal(
          <>
            <ShapeDropdownMenu
              open={menuOpen}
              onOpenChange={setMenuOpen}
              triggerRef={triggerRef}
              onRename={() => setRenameOpen(true)}
              onDuplicate={handleDuplicate}
              onDelete={handleDelete}
              downloads={downloads}
              onDownload={handleDownload}
            />
            <RenameDialog
              open={renameOpen}
              onOpenChange={setRenameOpen}
              currentName={title}
              onConfirm={handleRename}
            />
          </>,
          document.body,
        )}
    </div>
  );
}

// --- Dropdown Menu (rendered outside tldraw) ---

function ShapeDropdownMenu({
  open,
  onOpenChange,
  triggerRef,
  onRename,
  onDuplicate,
  onDelete,
  downloads,
  onDownload,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  triggerRef: React.RefObject<HTMLButtonElement | null>;
  onRename: () => void;
  onDuplicate: () => void;
  onDelete: () => void;
  downloads?: DownloadableMedia[];
  onDownload?: (media: DownloadableMedia) => void;
}) {
  const [pos, setPos] = useState({ top: 0, left: 0 });
  const { t } = useTranslation("canvas");

  useEffect(() => {
    if (open && triggerRef.current) {
      const rect = triggerRef.current.getBoundingClientRect();
      setPos({ top: rect.bottom + 4, left: rect.right });
    }
  }, [open, triggerRef]);

  if (!open) return null;

  return (
    <>
      {/* Backdrop to close menu */}
      <div className="fixed inset-0 z-50" onPointerDown={() => onOpenChange(false)} />
      <InteractiveZone
        className="fixed z-50 min-w-[140px] rounded-md border bg-popover p-1 shadow-md"
        style={{ top: pos.top, left: pos.left, transform: "translateX(-100%)" }}
      >
        <button
          type="button"
          className="flex w-full items-center gap-2 rounded-sm px-2 py-1.5 text-sm hover:bg-accent"
          onClick={() => {
            onOpenChange(false);
            onRename();
          }}
        >
          <PenIcon className="h-4 w-4" />
          {t("shapeMenu.rename")}
        </button>
        <button
          type="button"
          className="flex w-full items-center gap-2 rounded-sm px-2 py-1.5 text-sm hover:bg-accent"
          onClick={() => {
            onOpenChange(false);
            onDuplicate();
          }}
        >
          <CopyIcon className="h-4 w-4" />
          {t("shapeMenu.duplicate")}
        </button>
        {downloads &&
          downloads.length > 0 &&
          onDownload &&
          downloads.map((media) => (
            <button
              key={media.url}
              type="button"
              className="flex w-full items-center gap-2 rounded-sm px-2 py-1.5 text-sm hover:bg-accent"
              onClick={() => {
                onOpenChange(false);
                onDownload(media);
              }}
            >
              <DownloadIcon className="h-4 w-4" />
              {media.label}
            </button>
          ))}
        <div className="-mx-1 my-1 h-px bg-muted" />
        <button
          type="button"
          className="flex w-full items-center gap-2 rounded-sm px-2 py-1.5 text-sm text-red-600 hover:bg-accent"
          onClick={() => {
            onOpenChange(false);
            onDelete();
          }}
        >
          <TrashIcon className="h-4 w-4" />
          {t("shapeMenu.delete")}
        </button>
      </InteractiveZone>
    </>
  );
}

// --- Rename Dialog ---

function RenameDialog({
  open,
  onOpenChange,
  currentName,
  onConfirm,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  currentName: string;
  onConfirm: (name: string) => void;
}) {
  const [value, setValue] = useState(currentName);
  const inputRef = useRef<HTMLInputElement>(null);
  const { t } = useTranslation("canvas");

  useEffect(() => {
    if (open) {
      setValue(currentName);
      requestAnimationFrame(() => inputRef.current?.select());
    }
  }, [open, currentName]);

  const handleSubmit = () => {
    const trimmed = value.trim();
    if (trimmed) {
      onConfirm(trimmed);
    }
    onOpenChange(false);
  };

  if (!open) return null;

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent
        className="max-w-xs"
        onPointerDown={stopEventPropagation}
        onKeyDown={(e) => e.stopPropagation()}
      >
        <DialogHeader>
          <DialogTitle className="text-base">{t("shapeMenu.renameDialog.title")}</DialogTitle>
        </DialogHeader>
        <input
          ref={inputRef}
          type="text"
          value={value}
          onChange={(e) => setValue(e.target.value)}
          onKeyDown={(e) => {
            if (isComposingKey(e.nativeEvent)) return;
            if (e.key === "Enter") {
              e.preventDefault();
              handleSubmit();
            }
          }}
          className="w-full rounded-md border border-border bg-background px-3 py-2 text-sm outline-hidden focus:border-ring focus:ring-1 focus:ring-ring"
        />
        <DialogFooter>
          <button
            type="button"
            onClick={() => onOpenChange(false)}
            className="rounded-md px-3 py-1.5 text-sm text-muted-foreground hover:bg-muted"
          >
            {t("shapeMenu.renameDialog.cancel")}
          </button>
          <button
            type="button"
            onClick={handleSubmit}
            className="rounded-md bg-primary px-3 py-1.5 text-sm text-primary-foreground hover:bg-primary/90"
          >
            {t("shapeMenu.renameDialog.confirm")}
          </button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
