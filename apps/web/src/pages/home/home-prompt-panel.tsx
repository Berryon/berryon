import { ArrowRightIcon, ArrowUp, ImageSquare, PaletteIcon } from "@phosphor-icons/react";
import { skillSubmissionIssues, styleSkillInputs } from "@repo/shared";
import type { DragEvent } from "react";
import { useCallback, useState } from "react";
import { useTranslation } from "react-i18next";
import { Link } from "react-router";
import { ReferenceImageStack, type RefImage } from "@/components/canvas/reference-image-stack";
import { BerryonLoader } from "@/components/common/berryon-loader";
import { ROUTES } from "@/lib/routes";
import { HomePromptEditor } from "./home-prompt-editor";

interface HomePromptReferenceFile {
  id: string;
  file?: File;
  previewUrl: string;
  uploadedUrl?: string;
  status: "uploading" | "ready" | "failed";
}
interface HomePromptPanelProps {
  taskFields?: React.ReactNode;
  estimate?: React.ReactNode;
  taskValid?: boolean;
  currentPrompt: string;
  setCurrentPrompt: (value: string) => void;
  isCreating: boolean;
  onCreate: () => void;
  referenceFiles: HomePromptReferenceFile[];
  onPickReferenceFile: () => void;
  onReferenceFilesDrop: (files: File[]) => void;
  onRemoveReferenceFile: (id: string) => void;
  selectedSkill: { skillId: string; title: string } | null;
  onSkillChange: (skill: { skillId: string; title: string } | null) => void;
}

export function HomePromptPanel({
  taskFields,
  estimate,
  taskValid,
  currentPrompt,
  setCurrentPrompt,
  isCreating,
  onCreate,
  referenceFiles,
  onPickReferenceFile,
  onReferenceFilesDrop,
  onRemoveReferenceFile,
  selectedSkill,
  onSkillChange,
}: HomePromptPanelProps) {
  const { t } = useTranslation("projects");
  const [isDraggingReference, setIsDraggingReference] = useState(false);
  const readyCount = referenceFiles.filter((reference) => reference.status === "ready").length;
  const inputs = styleSkillInputs(selectedSkill?.skillId);
  const optionalPhoto = inputs.some((input) => input.kind === "image" && input.min === 0);
  const photoIssues =
    skillSubmissionIssues(
      inputs,
      currentPrompt,
      referenceFiles
        .filter((ref) => ref.status === "ready")
        .map((ref) => ref.uploadedUrl ?? ref.id),
    ).length > 0;
  const canCreate =
    !isCreating &&
    (taskValid ?? !photoIssues) &&
    referenceFiles.every((reference) => reference.status === "ready") &&
    (Boolean(selectedSkill) || currentPrompt.trim().length > 0 || readyCount > 0);
  const handleDragOver = useCallback((event: DragEvent<HTMLDivElement>) => {
    if (!Array.from(event.dataTransfer.types).includes("Files")) return;
    event.preventDefault();
    setIsDraggingReference(true);
  }, []);
  const handleDrop = useCallback(
    (event: DragEvent<HTMLDivElement>) => {
      const files = Array.from(event.dataTransfer.files);
      if (files.length === 0) return;
      event.preventDefault();
      setIsDraggingReference(false);
      onReferenceFilesDrop(files);
    },
    [onReferenceFilesDrop],
  );
  return (
    <div className="relative z-20">
      <div className="mb-4 pt-1 text-center sm:pt-2">
        <h1 className="text-2xl font-semibold tracking-tight sm:text-[26px]">{t("home.title")}</h1>
        <p className="mt-1.5 text-[13px] text-muted-foreground">{t("home.description")}</p>
      </div>
      <div className="mx-auto max-w-3xl" inert={isCreating} aria-busy={isCreating}>
        <div
          className={`rounded-2xl border p-3 shadow-[0_22px_54px_-24px_rgba(0,0,0,0.72)] ${isDraggingReference ? "border-ring bg-card" : "border-border/80 bg-card"}`}
          onDragOver={handleDragOver}
          onDragLeave={() => setIsDraggingReference(false)}
          onDrop={handleDrop}
        >
          {taskFields}
          <div className="flex items-start gap-3 px-2 py-2">
            <div className="shrink-0 pt-0.5">
              <ReferenceUploadControl
                referenceFiles={referenceFiles}
                onPickReferenceFile={onPickReferenceFile}
                onRemoveReferenceFile={onRemoveReferenceFile}
              />
            </div>
            <HomePromptEditor
              value={currentPrompt}
              onChange={setCurrentPrompt}
              skill={selectedSkill}
              onSkillChange={onSkillChange}
              disabled={isCreating}
              canSubmit={canCreate}
              onSubmit={onCreate}
              placeholder={t(taskFields ? "home.catalog.notes" : "home.promptPlaceholder")}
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
          <div className="mt-2 flex items-center justify-between gap-2 px-1">
            <p className="text-xs text-muted-foreground">{t("home.promptHint")}</p>
            {estimate && <span className="ml-auto text-xs">{estimate}</span>}
            <button
              type="button"
              onClick={onCreate}
              disabled={!canCreate}
              aria-label={t("home.create")}
              className="flex h-8 items-center gap-1.5 rounded-full bg-primary px-3.5 text-xs font-semibold text-primary-foreground transition-opacity hover:bg-primary/90 disabled:cursor-not-allowed disabled:opacity-30"
            >
              <span>{t("home.create")}</span>
              {isCreating ? (
                <BerryonLoader size="inline" />
              ) : (
                <ArrowUp className="h-3.5 w-3.5" weight="bold" />
              )}
            </button>
          </div>
          {!taskFields && selectedSkill && ((optionalPhoto && readyCount === 0) || photoIssues) ? (
            <p className="mt-2 text-xs text-muted-foreground" role="status">
              {t(photoIssues ? "home.skills.requiredPhoto" : "home.skills.optionalReference")}
            </p>
          ) : null}
        </div>
        <div className="mx-auto mt-2.5 flex w-fit max-w-full items-center gap-2 rounded-full border border-border/60 bg-card/60 px-3 py-1 text-xs text-muted-foreground">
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
  onPickReferenceFile,
  onRemoveReferenceFile,
}: {
  referenceFiles: HomePromptReferenceFile[];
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
  const label = t("home.referenceUpload.addCta");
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
      variant="square"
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
