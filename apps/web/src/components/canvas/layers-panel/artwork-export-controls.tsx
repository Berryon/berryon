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
  const [busy, setBusy] = useState(false);
  const pending = useRef(false);
  const [preview, setPreview] = useState<Preview | null>(null);
  const [boundsMode, setBoundsMode] = useState<"original" | "content">("original");
  useEffect(
    () => () => {
      if (preview) URL.revokeObjectURL(preview.url);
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
      a.click();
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
    <>
      {shapes.length === 1 && shapes[0].meta.exportBounds && (
        <Select
          value={boundsMode}
          onValueChange={(v) => setBoundsMode(v === "original" ? "original" : "content")}
        >
          <SelectTrigger className="h-8" aria-label={t("layers.exportBounds")}>
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="original">{t("layers.originalBounds")}</SelectItem>
            <SelectItem value="content">{t("layers.allContent")}</SelectItem>
          </SelectContent>
        </Select>
      )}
      <div className="flex flex-wrap gap-1">
        <Button size="sm" variant="outline" disabled={busy} onClick={() => prepare("png")}>
          {t("layers.exportPng")}
        </Button>
        <Button size="sm" variant="ghost" disabled={busy} onClick={() => prepare("jpeg")}>
          {t("layers.exportJpeg")}
        </Button>
        <Button
          size="sm"
          variant="ghost"
          disabled={
            busy ||
            !projectId ||
            !editableSiblings(editor, ids) ||
            (ids.length < 2 && shapes[0]?.type !== "group")
          }
          onClick={() => prepare("merge")}
        >
          {t(busy ? "floatingToolbar.merging" : "layers.merge")}
        </Button>
      </div>
      <Dialog
        open={!!preview}
        onOpenChange={(open) => {
          if (!open && !busy) setPreview(null);
        }}
      >
        <DialogContent className="max-w-xl">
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
    </>
  );
}
