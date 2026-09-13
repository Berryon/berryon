import { ArrowRightIcon, ArrowUp, ImageSquare, PaletteIcon, Sparkle } from "@phosphor-icons/react";
import type { DragEvent } from "react";
import { useCallback, useState } from "react";
import { useTranslation } from "react-i18next";
import { Link } from "react-router";
import { ReferenceImageStack, type RefImage } from "@/components/canvas/reference-image-stack";
import { ROUTES } from "@/lib/routes";
import { shouldSubmitHomePrompt } from "./home-prompt-panel-utils";

interface HomePromptReferenceFile {
  id: string;
  file?: File;
  previewUrl: string;
  uploadedUrl?: string;
  status: "uploading" | "ready" | "failed";
}
interface HomePromptPanelProps {
  currentPrompt: string;
  setCurrentPrompt: (value: string) => void;
  isCreating: boolean;
  onCreate: () => void;
  referenceFiles: HomePromptReferenceFile[];
  requiresReference: boolean;
  onPickReferenceFile: () => void;
  onReferenceFilesDrop: (files: File[]) => void;
  onRemoveReferenceFile: (id: string) => void;
  selectedSkill: { skillId: string; title: string } | null;
  onRemoveSkill: () => void;
}

export function HomePromptPanel({
  currentPrompt,
  setCurrentPrompt,
  isCreating,
  onCreate,
  referenceFiles,
  requiresReference,
  onPickReferenceFile,
  onReferenceFilesDrop,
  onRemoveReferenceFile,
  selectedSkill,
  onRemoveSkill,
}: HomePromptPanelProps) {
  const { t } = useTranslation("projects");
  const [isDraggingReference, setIsDraggingReference] = useState(false);
  const readyCount = referenceFiles.filter((reference) => reference.status === "ready").length;
  const canCreate =
    !isCreating &&
    referenceFiles.every((reference) => reference.status === "ready") &&
    (selectedSkill ? readyCount === 1 : currentPrompt.trim().length > 0 || readyCount > 0);
  const handleDragOver = useCallback((event: DragEvent<HTMLDivElement>) => {
    if (!Array.from(event.dataTransfer.items).some((item) => item.type.startsWith("image/")))
      return;
    event.preventDefault();
    setIsDraggingReference(true);
  }, []);
  const handleDrop = useCallback(
    (event: DragEvent<HTMLDivElement>) => {
      const files = Array.from(event.dataTransfer.files).filter((file) =>
        file.type.startsWith("image/"),
      );
      if (files.length === 0) return;
      event.preventDefault();
      setIsDraggingReference(false);
      onReferenceFilesDrop(files);
    },
    [onReferenceFilesDrop],
  );
  return (
    <div className="relative z-20">
      <div className="mb-6 pt-6 text-center sm:pt-10">
        <h1 className="text-2xl font-semibold tracking-tight sm:text-3xl">{t("home.title")}</h1>
        <p className="mt-2 text-sm text-muted-foreground">{t("home.description")}</p>
      </div>
      <div className="mx-auto max-w-2xl" inert={isCreating} aria-busy={isCreating}>
        <div
          className={`rounded-2xl border p-3 shadow-[0_24px_70px_rgba(0,0,0,0.28)] backdrop-blur-xl ${isDraggingReference ? "border-ring bg-card" : "border-border/80 bg-card/90"}`}
          onDragOver={handleDragOver}
          onDragLeave={() => setIsDraggingReference(false)}
          onDrop={handleDrop}
        >
          {selectedSkill ? (
            <div className="mb-2">
              <span className="inline-flex max-w-[220px] items-center gap-1 rounded-[9px] border border-border/80 bg-background/80 px-2 py-1 text-xs font-medium">
                <Sparkle className="h-3 w-3 shrink-0 text-muted-foreground" />
                <span className="truncate">@{selectedSkill.title}</span>
                <button
                  type="button"
                  onClick={onRemoveSkill}
                  aria-label={t("home.skills.remove")}
                  className="ml-1 text-muted-foreground hover:text-foreground"
                >
                  ×
                </button>
              </span>
            </div>
          ) : null}
          <div className="flex items-start gap-3 rounded-xl bg-secondary/40 px-4 py-3">
            <div className="shrink-0 pt-0.5">
              <ReferenceUploadControl
                referenceFiles={referenceFiles}
                requiresReference={requiresReference}
                onPickReferenceFile={onPickReferenceFile}
                onRemoveReferenceFile={onRemoveReferenceFile}
              />
            </div>
            <textarea
              aria-label={t("home.promptPlaceholder")}
              value={currentPrompt}
              onChange={(event) => setCurrentPrompt(event.target.value)}
              onKeyDown={(event) => {
                if (shouldSubmitHomePrompt(event.nativeEvent, canCreate)) {
                  event.preventDefault();
                  onCreate();
                }
              }}
              placeholder={t("home.promptPlaceholder")}
              rows={3}
              className="min-h-[84px] min-w-0 flex-1 resize-none bg-transparent text-sm leading-7 text-foreground outline-hidden placeholder:text-muted-foreground/70"
            />
          </div>
          {referenceFiles.some((reference) => reference.status === "uploading") && (
            <p className="mt-2 text-xs text-muted-foreground" role="status">
              {t("home.referenceUpload.uploading")}
            </p>
          )}
          {referenceFiles.some((reference) => reference.status === "failed") && (
            <p className="mt-2 text-xs text-destructive" role="status">
              {t("home.referenceUpload.failed")}
            </p>
          )}
          <div className="mt-2 flex items-center justify-between gap-2">
            <p className="text-xs text-muted-foreground">{t("home.promptHint")}</p>
            <button
              type="button"
              onClick={onCreate}
              disabled={!canCreate}
              aria-label={t("home.create")}
              className="flex h-9 items-center gap-1.5 rounded-full bg-primary px-3 text-primary-foreground transition-opacity hover:bg-primary/90 disabled:cursor-not-allowed disabled:opacity-30"
            >
              {isCreating ? (
                <Sparkle className="h-4 w-4 animate-spin" />
              ) : (
                <>
                  {t("home.create")}
                  <ArrowUp className="h-4 w-4" weight="bold" />
                </>
              )}
            </button>
          </div>
          {selectedSkill && readyCount > 1 ? (
            <p className="mt-2 text-xs text-destructive">{t("home.skills.singleReference")}</p>
          ) : null}
        </div>
        <div className="mx-auto mt-4 flex w-fit max-w-full items-center gap-2 rounded-full border border-border/70 bg-card/65 px-3 py-2 text-xs text-muted-foreground">
          <PaletteIcon className="h-3.5 w-3.5 shrink-0 text-foreground" aria-hidden="true" />
          <span className="min-w-0">
            <span className="font-medium text-foreground">{t("home.brandKitIntro.label")}</span>
            <span className="hidden sm:inline"> · {t("home.brandKitIntro.description")}</span>
          </span>
          <Link
            to={ROUTES.BRAND_KITS}
            className="inline-flex shrink-0 items-center gap-1 font-medium text-foreground hover:underline"
          >
            {t("home.brandKitIntro.action")}
            <ArrowRightIcon className="h-3 w-3" aria-hidden="true" />
          </Link>
        </div>
      </div>
    </div>
  );
}

function ReferenceUploadControl({
  referenceFiles,
  requiresReference,
  onPickReferenceFile,
  onRemoveReferenceFile,
}: {
  referenceFiles: HomePromptReferenceFile[];
  requiresReference: boolean;
  onPickReferenceFile: () => void;
  onRemoveReferenceFile: (id: string) => void;
}) {
  const { t } = useTranslation("projects");
  const refs = referenceFiles.map(
    (reference) =>
      ({
        id: reference.id,
        src: reference.uploadedUrl ?? reference.previewUrl,
        file: reference.file,
        locked: false,
        status: reference.status,
      }) satisfies RefImage,
  );
  const label = requiresReference
    ? t("home.referenceUpload.requiredCta")
    : t("home.referenceUpload.addCta");
  return (
    <ReferenceImageStack
      refs={refs}
      onRemove={onRemoveReferenceFile}
      addLabel={label}
      removeLabel={t("home.referenceUpload.remove")}
      lockedLabel={t("home.referenceUpload.previewAlt")}
      limitLabel={t("home.referenceUpload.limit", { count: 14 })}
      uploadingLabel={t("home.referenceUpload.uploading")}
      maxRefs={14}
      empty
      variant="portrait"
      addMenuItems={[
        {
          id: "upload",
          label,
          icon: <ImageSquare className="h-4 w-4" />,
          onSelect: onPickReferenceFile,
        },
      ]}
    />
  );
}
