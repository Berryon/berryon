import { CopyIcon, WarningIcon } from "@phosphor-icons/react";
import { useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import { toast } from "sonner";
import { type TLComponents, type TLEditorComponents, useEditor, useReadonly } from "tldraw";
import { Button } from "@/components/ui/button";
import { requestCanvasSave } from "@/lib/canvas-events";
import { safeDeleteShape } from "@/lib/safe-tldraw";
import { captureException } from "@/lib/sentry";

// Module-level dedup so render-loop crashes do not spam toasts.
const lastToastAt = new Map<string, number>();
const TOAST_DEDUP_MS = 2000;

function maybeToastOnce(key: string, message: string) {
  const now = Date.now();
  const prev = lastToastAt.get(key) ?? 0;
  if (now - prev < TOAST_DEDUP_MS) return;
  lastToastAt.set(key, now);
  toast.error(message);
}

function ErrorDetails({ error }: { error: unknown }) {
  const { t } = useTranslation("canvas");
  const message =
    error instanceof Error
      ? `${error.message}\n\n${error.stack ?? ""}`
      : typeof error === "string"
        ? error
        : "Unknown error";

  async function handleCopy() {
    try {
      await navigator.clipboard.writeText(message);
      toast.success(t("errors.copied"));
    } catch {
      // Clipboard may be unavailable in some embeds.
    }
  }

  return (
    <details className="mt-3 text-left">
      <summary className="cursor-pointer text-xs text-muted-foreground">
        {t("errors.showDetails")}
      </summary>
      <div className="mt-2 max-h-40 overflow-auto rounded border border-border bg-muted/40 p-2 font-mono text-[10px] leading-relaxed text-muted-foreground">
        {message}
      </div>
      <button
        type="button"
        onClick={handleCopy}
        className="mt-1 inline-flex items-center gap-1 text-[11px] text-muted-foreground hover:text-foreground"
      >
        <CopyIcon size={12} /> {t("errors.copy")}
      </button>
    </details>
  );
}

const ShapeErrorFallback: NonNullable<TLEditorComponents["ShapeErrorFallback"]> = ({ error }) => {
  const { t: tCanvas } = useTranslation("canvas");
  const { t: tCommon } = useTranslation("common");
  const editor = useEditor();
  const isReadonly = useReadonly();
  const [hasSelection, setHasSelection] = useState(() => editor.getSelectedShapeIds().length > 0);

  useEffect(() => {
    return editor.store.listen(() => {
      setHasSelection(editor.getSelectedShapeIds().length > 0);
    });
  }, [editor]);

  useEffect(() => {
    const message = error instanceof Error ? error.message : String(error);
    console.error("[tldraw] Shape render failed", error);
    captureException(error, {
      contexts: {
        tldraw: {
          surface: "shape",
        },
      },
    });
    maybeToastOnce(`shape:${message}`, tCommon("errors.operationFailed"));
  }, [error, tCommon]);

  function handleDelete() {
    if (isReadonly) return;
    const ids = editor.getSelectedShapeIds();
    if (ids.length === 0) return;
    for (const id of ids) safeDeleteShape(editor, id);
    requestCanvasSave();
  }

  return (
    <div className="flex h-full w-full flex-col items-center justify-center gap-2 rounded-xl border border-dashed border-border bg-muted/40 p-3 text-center">
      <WarningIcon size={20} className="text-muted-foreground" />
      <span className="text-xs font-medium text-foreground">
        {tCanvas("errors.shapeRenderFailed")}
      </span>
      {!isReadonly && (
        <Button size="sm" variant="ghost" onClick={handleDelete} disabled={!hasSelection}>
          {tCanvas("errors.deleteShape")}
        </Button>
      )}
      <ErrorDetails error={error} />
    </div>
  );
};

const ErrorFallback: NonNullable<TLEditorComponents["ErrorFallback"]> = ({ error }) => {
  const { t } = useTranslation("canvas");

  useEffect(() => {
    console.error("[tldraw] Editor crashed", error);
    captureException(error, {
      contexts: {
        tldraw: {
          surface: "editor",
        },
      },
    });
  }, [error]);

  return (
    <div className="absolute inset-0 z-60 flex items-center justify-center bg-background/80 backdrop-blur-sm">
      <div className="max-w-md rounded-xl border border-border bg-card p-6 shadow-[0_28px_60px_rgba(0,0,0,0.36)]">
        <h2 className="text-lg font-semibold text-foreground">{t("errors.canvasError")}</h2>
        <p className="mt-2 text-sm text-muted-foreground">{t("errors.canvasErrorDescription")}</p>
        <div className="mt-4 flex justify-end">
          <Button onClick={() => window.location.reload()}>{t("errors.refreshPage")}</Button>
        </div>
        <ErrorDetails error={error} />
      </div>
    </div>
  );
};

export const tldrawErrorComponents: Partial<TLComponents> = {
  ErrorFallback,
  ShapeErrorFallback,
};
