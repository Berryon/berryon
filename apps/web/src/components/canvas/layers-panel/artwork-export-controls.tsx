import { DownloadSimpleIcon } from "@phosphor-icons/react";
import { useEffect, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { toast } from "sonner";
import { type TLShape, useEditor } from "tldraw";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { artworkFingerprint, renderArtwork } from "@/lib/canvas-artwork-export";
import { editableSiblings, selectionRoots } from "@/lib/canvas-layer-actions";
import { runFlattenShapes } from "@/lib/flatten-shapes-handler";
import { useAIStore } from "@/stores/use-ai-store";

type Preview = {
  url: string;
  fingerprint: string;
  shapes: TLShape[];
  action: "png" | "jpeg" | "merge";
  width: number;
  height: number;
};
export function ArtworkExportControls({ shapes }: { shapes: TLShape[] }) {
  const editor = useEditor();
  const { t } = useTranslation("canvas");
  const projectId = useAIStore((s) => s.projectId);
  const [format, setFormat] = useState<"png" | "jpeg">("png");
  const [busy, setBusy] = useState(false);
  const pending = useRef(false);
  const [preview, setPreview] = useState<Preview | null>(null);
  const [boundsMode, setBoundsMode] = useState<"original" | "content">("original");
  useEffect(
    () => () => {
      if (preview) {
        const url = preview.url;
        setTimeout(() => URL.revokeObjectURL(url), 60_000);
      }
    },
    [preview],
  );
  const ids = selectionRoots(
    editor,
    shapes.map((s) => s.id),
  );
  const prepare = async (action: Preview["action"]) => {
    if (pending.current) return;
    pending.current = true;
    setBusy(true);
    try {
      const result = await renderArtwork(
        editor,
        ids,
        action === "jpeg" ? "jpeg" : "png",
        boundsMode,
      );
      if (!editor.isDisposed)
        setPreview({
          url: URL.createObjectURL(result.blob),
          fingerprint: result.fingerprint,
          shapes,
          action,
          width: result.width,
          height: result.height,
        });
    } catch (e) {
      toast.error(e instanceof Error ? e.message : t("floatingToolbar.mergeFailed"));
    } finally {
      pending.current = false;
      setBusy(false);
    }
  };
  const finish = async () => {
    if (!preview || pending.current) return;
    if (preview.action !== "merge") {
      const a = document.createElement("a");
      a.href = preview.url;
      a.download = `berryon-${Date.now()}.${preview.action === "jpeg" ? "jpg" : "png"}`;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      setPreview(null);
      return;
    }
    if (
      !projectId ||
      preview.fingerprint !==
        artworkFingerprint(
          editor,
          preview.shapes.map((s) => s.id),
        )
    ) {
      toast.error(t("layers.changedDuringMerge"));
      setPreview(null);
      return;
    }
    pending.current = true;
    setBusy(true);
    try {
      await runFlattenShapes({ editor, shapes: preview.shapes, projectId, boundsMode });
      setPreview(null);
    } catch (e) {
      toast.error(e instanceof Error ? e.message : t("floatingToolbar.mergeFailed"));
    } finally {
      pending.current = false;
      setBusy(false);
    }
  };
  if (!ids.length) return null;
  return (
    <div
      className="shrink-0 space-y-2 border-t border-border/60 px-1 pt-3 mt-3"
      data-testid="layer-export-controls"
    >
      {shapes.length === 1 && shapes[0].meta.exportBounds && (
        <Select
          value={boundsMode}
          onValueChange={(v) => setBoundsMode(v === "original" ? "original" : "content")}
        >
          <SelectTrigger
            className="h-8 min-w-0 rounded-[6px] bg-background px-2 text-xs"
            aria-label={t("layers.exportBounds")}
          >
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="original">{t("layers.originalBounds")}</SelectItem>
            <SelectItem value="content">{t("layers.allContent")}</SelectItem>
          </SelectContent>
        </Select>
      )}
      <div className="grid grid-cols-[80px_minmax(0,1fr)] gap-2">
        <Select value={format} onValueChange={(v) => setFormat(v === "jpeg" ? "jpeg" : "png")}>
          <SelectTrigger
            className="h-8 min-w-0 rounded-[6px] bg-background px-2 text-xs"
            aria-label={t("layers.exportFormat")}
          >
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="png">PNG</SelectItem>
            <SelectItem value="jpeg">JPG</SelectItem>
          </SelectContent>
        </Select>
        <Button
          size="sm"
          className="h-8 min-w-0 rounded-[6px] border-transparent bg-foreground px-2 text-xs text-background hover:bg-foreground/90"
          disabled={busy}
          onClick={() => prepare(format)}
        >
          <DownloadSimpleIcon />
          {t("contextMenu.export")}
        </Button>
      </div>
      {(ids.length > 1 || shapes[0]?.type === "group") && (
        <Button
          size="sm"
          variant="ghost"
          className="h-8 w-full rounded-[6px] text-xs"
          disabled={busy || !projectId || !editableSiblings(editor, ids)}
          onClick={() => prepare("merge")}
        >
          {t(busy ? "floatingToolbar.merging" : "layers.merge")}
        </Button>
      )}
      <Dialog
        open={!!preview}
        onOpenChange={(open) => {
          if (!open && !busy) setPreview(null);
        }}
      >
        <DialogContent style={{ zIndex: 400 }} className="max-w-xl">
          <DialogHeader>
            <DialogTitle>{t("layers.exportPreview")}</DialogTitle>
            <DialogDescription>
              {t(preview?.action === "merge" ? "layers.mergeHint" : "layers.exportHint")}
            </DialogDescription>
          </DialogHeader>
          {preview && (
            <>
              <img
                src={preview.url}
                alt={t("layers.exportPreview")}
                className="max-h-[50vh] w-full rounded object-contain bg-muted"
              />
              <p className="text-xs text-muted-foreground">
                {preview.width} × {preview.height} ·{" "}
                {t(
                  preview.action === "jpeg"
                    ? "layers.whiteBackground"
                    : "layers.transparentBackground",
                )}
              </p>
            </>
          )}
          <DialogFooter>
            <Button variant="ghost" disabled={busy} onClick={() => setPreview(null)}>
              {t("layers.cancel")}
            </Button>
            <Button disabled={busy} onClick={finish}>
              {t(preview?.action === "merge" ? "layers.merge" : "layers.download")}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
