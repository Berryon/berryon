import { DownloadSimpleIcon } from "@phosphor-icons/react";
import { useCallback, useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import { type TLImageShape, type TLShapeId, useEditor } from "tldraw";
import { BerryonLoader } from "@/components/common/berryon-loader";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogTitle } from "@/components/ui/dialog";
import { Switch } from "@/components/ui/switch";
import { downloadBlob, fetchAsBlob } from "@/lib/download-utils";
import type { ImageMeta } from "@/lib/image-assets";
import { formatCompressBytes } from "@/lib/image-compress";
import type { InkvecProgress } from "@/lib/svg/inkvec.worker";
import { InkvecClient, type InkvecResult } from "@/lib/svg/inkvec-client";
import {
  type InkvecPresetId,
  isAnimatedImageBlob,
  placeVectorizedSvgOnCanvas,
} from "@/lib/svg/inkvec-presets";
import { ImageVectorizePreview, VectorizeChoices } from "./image-vectorize-preview";

interface Props {
  projectId: string;
  shapeId: TLShapeId;
  onClose: () => void;
  client?: Pick<InkvecClient, "trace" | "dispose">;
}
type Source =
  | { status: "loading" | "error" | "animated" }
  | {
      status: "ready";
      blob: Blob;
      url: string;
      baseName: string;
      mimeType: string;
      naturalSize?: { width: number; height: number };
    };

export function ImageVectorizeDialog({ projectId, shapeId, onClose, client: provided }: Props) {
  const editor = useEditor();
  const { t } = useTranslation("canvas");
  const [client] = useState(() => provided ?? new InkvecClient());
  const [source, setSource] = useState<Source>({ status: "loading" });
  const [reload, setReload] = useState(0);
  const [retry, setRetry] = useState(0);
  const [preset, setPreset] = useState<InkvecPresetId>("color");
  const [transparentBackground, setTransparent] = useState(false);
  const [progress, setProgress] = useState<InkvecProgress | null>(null);
  const [result, setResult] = useState<{ key: string; output: InkvecResult } | null>(null);
  const [failed, setFailed] = useState(false);
  const [placeError, setPlaceError] = useState(false);
  useEffect(() => () => client.dispose(), [client]);
  const restoreCloseFocus = useCallback(() => {
    const active = document.activeElement;
    if (
      active &&
      active !== document.body &&
      active !== document.documentElement &&
      active.isConnected
    ) {
      return;
    }
    const selected = editor.getSelectedShapeIds?.() ?? [];
    if (selected.length === 1 && selected[0] === shapeId) {
      const trigger = document.querySelector<HTMLElement>("[data-canvas-toolbar-more]");
      if (trigger?.isConnected) {
        trigger.focus({ preventScroll: true });
        return;
      }
    }
    editor.focus?.();
    const container = editor.getContainer?.();
    if (container?.isConnected && document.activeElement !== container) {
      if (container.tabIndex < 0) container.tabIndex = -1;
      container.focus({ preventScroll: true });
    }
  }, [editor, shapeId]);

  useEffect(
    () => () => {
      // Queue after Radix FocusScope's unmount timeout(0) so host unmounts restore toolbar/canvas focus cleanly.
      setTimeout(() => {
        if (typeof document !== "undefined") restoreCloseFocus();
      }, 0);
    },
    [restoreCloseFocus],
  );

  const requestKey = `${shapeId}:${reload}:${preset}:${transparentBackground}`;
  const activeResult = result?.key === requestKey && !failed ? result.output : null;

  useEffect(() => {
    void reload;
    void projectId;
    setSource({ status: "loading" });
    setResult(null);
    const shape = editor.getShape<TLImageShape>(shapeId);
    const asset =
      shape?.type === "image" && shape.props.assetId ? editor.getAsset(shape.props.assetId) : null;
    if (shape?.type !== "image" || asset?.type !== "image" || !asset.props.src) {
      setSource({ status: "error" });
      return;
    }
    if (asset.props.isAnimated || asset.props.mimeType === "image/gif") {
      setSource({ status: "animated" });
      return;
    }
    const url = asset.props.src;
    const meta = shape.meta as ImageMeta;
    const name = meta.originalFileName || meta.name || asset.props.name;
    const baseName = name?.replace(/\.[^./\\]+$/, "") || t("floatingToolbar.vectorize");
    const naturalSize =
      meta.originalWidth && meta.originalHeight
        ? { width: meta.originalWidth, height: meta.originalHeight }
        : asset.props.w > 0 && asset.props.h > 0
          ? { width: asset.props.w, height: asset.props.h }
          : undefined;
    const controller = new AbortController();
    fetchAsBlob(url, url.startsWith("data:") ? undefined : controller.signal)
      .then(async (blob) => {
        if (controller.signal.aborted) return;
        const mimeType = blob.type.startsWith("image/") ? blob.type : (asset.props.mimeType ?? "");
        const animated = /^image\/gif\b/i.test(mimeType) || (await isAnimatedImageBlob(blob));
        if (controller.signal.aborted) return;
        if (animated) {
          setSource({ status: "animated" });
          return;
        }
        setSource({ status: "ready", url, blob, baseName, mimeType, naturalSize });
      })
      .catch(() => {
        if (!controller.signal.aborted) setSource({ status: "error" });
      });
    return () => controller.abort();
  }, [editor, projectId, shapeId, t, reload]);

  useEffect(() => {
    void retry;
    setFailed(false);
    setPlaceError(false);
    if (source.status !== "ready") return;
    let current = true;
    setProgress({ stage: "tracing" });
    const { blob } = source;
    const traceKey = requestKey;
    client
      .trace({ blob, preset, transparentBackground }, (p) => {
        if (current) setProgress(p);
      })
      .then((output) => {
        if (current) setResult({ key: traceKey, output });
      })
      .catch((error) => {
        if (current && error?.name !== "AbortError") setFailed(true);
      })
      .finally(() => {
        if (current) setProgress(null);
      });
    return () => {
      current = false;
    };
  }, [client, source, preset, transparentBackground, retry, requestKey]);

  function place() {
    if (!activeResult || source.status !== "ready") return;
    try {
      placeVectorizedSvgOnCanvas({
        editor,
        sourceShapeId: shapeId,
        svgText: activeResult.svgText,
        baseName: source.baseName,
      });
      onClose();
    } catch {
      setPlaceError(true);
    }
  }

  return (
    <Dialog
      open
      onOpenChange={(open) => {
        if (!open) onClose();
      }}
    >
      <DialogContent
        tabIndex={-1}
        onOpenAutoFocus={(event) => {
          event.preventDefault();
          (event.currentTarget as HTMLElement).focus();
        }}
        onCloseAutoFocus={(event) => {
          event.preventDefault();
          restoreCloseFocus();
        }}
        style={{ zIndex: 300, maxWidth: 780 }}
        className="max-h-[calc(100dvh-32px)] w-[min(780px,calc(100vw-24px))] gap-4 overflow-y-auto overscroll-contain p-5 outline-hidden"
        closeLabel={t("floatingToolbar.vectorizeClose")}
        srDescription={t("floatingToolbar.vectorizeDescription")}
      >
        <DialogTitle className="pr-8 text-base font-semibold">
          {t("floatingToolbar.vectorize")}
        </DialogTitle>
        {source.status === "loading" && (
          <div className="flex h-36 items-center justify-center gap-2 text-sm">
            <BerryonLoader size="region" />
            {t("floatingToolbar.vectorizeLoading")}
          </div>
        )}
        {source.status === "error" && (
          <div className="flex items-center justify-between gap-3 text-sm" role="alert">
            {t("floatingToolbar.vectorizeSourceError")}
            <Button variant="outline" onClick={() => setReload((n) => n + 1)}>
              {t("floatingToolbar.vectorizeRetry")}
            </Button>
          </div>
        )}
        {source.status === "animated" && (
          <p className="text-sm text-muted-foreground">{t("floatingToolbar.vectorizeAnimated")}</p>
        )}
        {source.status === "ready" && (
          <>
            <ImageVectorizePreview
              url={source.url}
              svgText={failed ? undefined : result?.output.svgText}
              naturalSize={source.naturalSize}
              progress={progress}
              transparentBackground={transparentBackground}
            />
            {failed && (
              <div
                className="flex items-center justify-between gap-2 text-sm text-destructive"
                role="alert"
              >
                {t("floatingToolbar.vectorizeFailed")}
                <Button variant="outline" size="sm" onClick={() => setRetry((n) => n + 1)}>
                  {t("floatingToolbar.vectorizeRetry")}
                </Button>
              </div>
            )}
            <div className="space-y-1.5">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <VectorizeChoices<InkvecPresetId>
                  label={t("floatingToolbar.vectorizePreset")}
                  values={["color", "detail", "monochrome", "compact"]}
                  selected={preset}
                  onChange={setPreset}
                  display={(id) => t(`floatingToolbar.vectorize_${id}`)}
                />
                <label htmlFor="inkvec-transparent" className="flex items-center gap-2 text-sm">
                  {t("floatingToolbar.vectorizeTransparent")}
                  <Switch
                    id="inkvec-transparent"
                    checked={transparentBackground}
                    onCheckedChange={setTransparent}
                  />
                </label>
              </div>
              <p className="text-xs text-muted-foreground">
                {t(`floatingToolbar.vectorizePresetHint_${preset}`)}
              </p>
            </div>
            {placeError && (
              <p role="alert" className="text-sm text-destructive">
                {t("floatingToolbar.vectorizePlaceError")}
              </p>
            )}
            <div className="flex flex-wrap items-center justify-between gap-3 border-t pt-4">
              <div className="flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
                <span className="rounded-full bg-muted px-2 py-1 font-medium text-foreground">
                  {t("floatingToolbar.vectorizeLocal")}
                </span>
                {activeResult &&
                  t("floatingToolbar.vectorizeMetrics", {
                    count: activeResult.pathCount,
                    pathCount: activeResult.pathCount,
                    sizeLabel: formatCompressBytes(activeResult.byteSize),
                  })}
              </div>
              <div className="flex flex-wrap gap-2">
                <Button
                  variant="outline"
                  disabled={!activeResult || Boolean(progress)}
                  onClick={() => {
                    if (activeResult)
                      downloadBlob(
                        new Blob([activeResult.svgText], { type: "image/svg+xml" }),
                        `${source.baseName}.svg`,
                      );
                  }}
                >
                  <DownloadSimpleIcon />
                  {t("floatingToolbar.vectorizeDownload")}
                </Button>
                <Button disabled={!activeResult || Boolean(progress)} onClick={place}>
                  {t("floatingToolbar.vectorizePlace")}
                </Button>
              </div>
            </div>
          </>
        )}
      </DialogContent>
    </Dialog>
  );
}
