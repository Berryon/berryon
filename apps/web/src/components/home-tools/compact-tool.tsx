import { DownloadSimple } from "@phosphor-icons/react";
import { type ReactNode, useEffect, useState } from "react";
import { createPortal } from "react-dom";
import { useTranslation } from "react-i18next";
import { CdnImage } from "@/components/common/cdn-image";
import { Button } from "@/components/ui/button";
import {
  downloadBlob,
  encodeImageBlob,
  fetchAsBlob,
  getImageExportFormatFromMimeType,
} from "@/lib/download-utils";
import { queryClient } from "@/lib/query-client";
import { MarketingToolReferenceUpload } from "../../../marketing/components/marketing/MarketingToolReferenceUpload";
import type { ReferenceImageState } from "../../../marketing/components/marketing/marketing-tool-reference-image";
import { accountCopy } from "../../../marketing/data/locales/account";
import { componentCopy } from "../../../marketing/data/locales/components";
import type { MarketingLocale } from "../../../marketing/lib/i18n";
import {
  getPrimaryImageResult,
  type MarketingToolTaskSummary,
  readStorage,
} from "../../../marketing/lib/marketing-tools-api";

export type CompactPresentation = { container?: HTMLDivElement | null; owner: string };

type Props = {
  compact: CompactPresentation;
  slug: string;
  locale: MarketingLocale;
  sourceKey: string;
  task: MarketingToolTaskSummary | null;
  reference: ReferenceImageState | null;
  referenceError: string | null;
  error: string | null;
  busy: boolean;
  canSubmit: boolean;
  onFile: (file: File | null) => void;
  onSubmit: () => void;
  children?: ReactNode;
};

export function CompactTool({
  compact,
  slug,
  locale,
  sourceKey,
  task,
  reference,
  referenceError,
  error,
  busy,
  canSubmit,
  onFile,
  onSubmit,
  children,
}: Props) {
  const { t } = useTranslation("app", { keyPrefix: "homeTools" });
  const copy = componentCopy[locale].marketingToolRunner;
  const account = accountCopy[locale];
  const result = getPrimaryImageResult(task);
  const [dismissed, setDismissed] = useState<string>();
  const [downloadError, setDownloadError] = useState(false);
  const [size, setSize] = useState("");
  const completed = task?.status === "succeeded" ? task.id : undefined;
  useEffect(() => {
    if (!completed) return;
    void queryClient.invalidateQueries({ queryKey: ["marketing-history", compact.owner] });
    void queryClient.invalidateQueries({ queryKey: ["user", "me", compact.owner] });
  }, [completed, compact.owner]);
  if (compact.container === null) return null;
  const saved = readStorage(`${sourceKey}:source`)?.split("\n");
  const source = saved && saved[0] === task?.id ? saved[1] : undefined;
  const compare = slug === "ai-watermark-remover" || slug === "ai-background-changer";
  const cutout = slug === "ai-background-remover";
  async function download() {
    if (!result) return;
    setDownloadError(false);
    try {
      let blob = await fetchAsBlob(result.url);
      if (cutout && blob.type !== "image/png") blob = await encodeImageBlob(blob, "png");
      const ext =
        getImageExportFormatFromMimeType(blob.type) ?? result.url.split("?")[0].split(".").pop();
      downloadBlob(blob, `${slug}-${result.mediaId}.${ext}`);
    } catch {
      setDownloadError(true);
    }
  }
  let content: ReactNode;
  if (completed && result && dismissed !== completed) {
    content = (
      <div className="grid gap-4">
        <div className={compare && source ? "grid grid-cols-2 gap-3" : "grid"}>
          {compare && source && (
            <figure>
              <CdnImage
                alt={t("before")}
                className="h-64 w-full rounded-xl bg-muted object-contain"
                src={source}
              />
              <figcaption className="mt-1 text-sm text-muted-foreground">{t("before")}</figcaption>
            </figure>
          )}
          <figure>
            <CdnImage
              alt={t("after")}
              src={result.url}
              className={`h-64 w-full rounded-xl bg-muted object-contain ${cutout ? "cutout-checkerboard" : ""}`}
              onLoad={(event) =>
                setSize(
                  `${event.currentTarget.naturalWidth} × ${event.currentTarget.naturalHeight}`,
                )
              }
            />
            <figcaption className="mt-1 text-sm text-muted-foreground">
              {t("after")} {size}
            </figcaption>
          </figure>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button onClick={download}>
            <DownloadSimple />
            {account.download}
          </Button>
          <Button
            variant="outline"
            onClick={() => {
              setDismissed(completed);
              setDownloadError(false);
              onFile(null);
            }}
          >
            {t("again")}
          </Button>
        </div>
        {downloadError && <p role="alert">{account.downloadFailed}</p>}
      </div>
    );
  } else {
    content = (
      <div className="grid gap-4">
        <fieldset disabled={busy} className="grid min-w-0 gap-4">
          <MarketingToolReferenceUpload
            inputId={`${slug}-image`}
            copy={copy.referenceUpload}
            fileName={reference?.fileName ?? null}
            previewUrl={reference?.previewUrl ?? null}
            error={referenceError}
            onFileChange={onFile}
            size="large"
          />
          {children}
        </fieldset>
        {slug === "ai-watermark-remover" && (
          <p className="text-sm text-muted-foreground">{copy.automaticWatermark.rightsNote}</p>
        )}
        <Button disabled={!canSubmit || busy} aria-busy={busy} onClick={onSubmit}>
          {busy ? copy.generating : copy.generateResult}
        </Button>
        {error && (
          <p role="alert" className="text-sm text-destructive">
            {error}
          </p>
        )}
      </div>
    );
  }
  return compact.container ? createPortal(content, compact.container) : content;
}
