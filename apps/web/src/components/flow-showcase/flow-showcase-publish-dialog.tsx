import { CheckCircleIcon } from "@phosphor-icons/react";
import { MAX_FLOW_SHOWCASE_LEARN_POINTS, type NodeFlowDocument } from "@repo/shared";
import { useId, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { useNavigate } from "react-router";
import { toast } from "sonner";
import { MediaThumbnail } from "@/components/common/media-thumbnail";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import { usePublishFlowShowcase } from "@/hooks/use-flow-showcases";
import {
  buildShowcasePublishInput,
  collectShowcasePublishErrors,
  deriveShowcaseAspectRatio,
  EMPTY_SHOWCASE_COPY_DRAFT,
  FLOW_SHOWCASE_ASPECT_RATIOS,
  FLOW_SHOWCASE_LIMITS,
  formatShowcaseRuntime,
  getShowcasePublishErrorLimit,
  listPublishableImages,
  listPublishableVideos,
  type NodeFlowMediaNode,
  pickDefaultCoverNode,
  pickDefaultFilmNode,
  runtimeSecondsFromDuration,
  type ShowcaseCopyDraft,
  type ShowcaseCopyField,
  type ShowcaseFormError,
  type ShowcaseFormField,
} from "@/lib/flow-showcase";
import { ROUTES } from "@/lib/routes";
import { cn } from "@/lib/utils";

const DEFAULT_ASPECT_RATIO = "16:9";

// One control height and radius for every field so the runtime input and the ratio select match.
const FIELD_CLASS = "h-10 rounded-lg px-3 aria-invalid:border-destructive";
const TEXTAREA_CLASS = "rounded-lg aria-invalid:border-destructive";

/** DOM id suffix for a form field; the ratio keeps its short historical name. */
function fieldSuffix(field: ShowcaseFormField): string {
  return field === "aspectRatio" ? "ratio" : field.replace(".", "-");
}

interface FlowShowcasePublishDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  projectId: string;
  document: NodeFlowDocument;
  /** The server snapshots the saved project, so the canvas must have finished saving. */
  ready: boolean;
}

/** Admin: snapshot this canvas as a template, choosing the finished film and its cover. */
export function FlowShowcasePublishDialog({
  open,
  onOpenChange,
  ...form
}: FlowShowcasePublishDialogProps) {
  const { t } = useTranslation("nodeFlow");
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent
        className="flex max-h-[calc(100dvh-2rem)] w-[calc(100%-2rem)] max-w-3xl flex-col gap-0 overflow-hidden p-0"
        closeLabel={t("showcase.detail.close")}
      >
        <DialogHeader className="shrink-0 px-5 pt-5 pb-4 pr-12 text-left sm:px-7 sm:pt-7">
          <DialogTitle className="text-xl font-semibold">{t("showcase.publish.title")}</DialogTitle>
          <DialogDescription>{t("showcase.publish.description")}</DialogDescription>
        </DialogHeader>
        <PublishForm {...form} onClose={() => onOpenChange(false)} />
      </DialogContent>
    </Dialog>
  );
}

function FieldError({ id, message }: { id: string; message: string | undefined }) {
  if (!message) return null;
  return (
    <p id={id} className="text-xs text-destructive">
      {message}
    </p>
  );
}

function CopyFields({
  idPrefix,
  legend,
  hint,
  draft,
  disabled,
  errors,
  onChange,
  onEdit,
}: {
  idPrefix: string;
  legend: string;
  hint: string;
  draft: ShowcaseCopyDraft;
  disabled: boolean;
  /** Localized messages by field. */
  errors: Partial<Record<ShowcaseCopyField, string>>;
  onChange: (next: ShowcaseCopyDraft) => void;
  onEdit: (field: ShowcaseCopyField) => void;
}) {
  const { t } = useTranslation("nodeFlow");
  const set = (key: ShowcaseCopyField) => (value: string) => {
    onEdit(key);
    onChange({ ...draft, [key]: value });
  };
  const aria = (key: ShowcaseCopyField, extra?: string) => ({
    "aria-invalid": errors[key] ? (true as const) : undefined,
    "aria-describedby":
      [errors[key] ? `${idPrefix}-${key}-error` : null, extra].filter(Boolean).join(" ") ||
      undefined,
  });
  return (
    <fieldset className="min-w-0" disabled={disabled}>
      <legend className="text-sm font-semibold text-foreground">{legend}</legend>
      {/* Both columns carry a hint of the same reserved height so their fields line up. */}
      <p className="mt-1 mb-4 text-xs leading-4 text-muted-foreground md:min-h-8">{hint}</p>
      <div className="grid gap-4">
        <div className="grid gap-2">
          <Label htmlFor={`${idPrefix}-title`}>{t("showcase.publish.fieldTitle")}</Label>
          <Input
            id={`${idPrefix}-title`}
            className={FIELD_CLASS}
            value={draft.title}
            maxLength={FLOW_SHOWCASE_LIMITS.title}
            onChange={(event) => set("title")(event.target.value)}
            {...aria("title")}
          />
          <FieldError id={`${idPrefix}-title-error`} message={errors.title} />
        </div>
        <div className="grid gap-2">
          <Label htmlFor={`${idPrefix}-logline`}>{t("showcase.publish.fieldLogline")}</Label>
          <Textarea
            id={`${idPrefix}-logline`}
            className={TEXTAREA_CLASS}
            rows={3}
            value={draft.logline}
            maxLength={FLOW_SHOWCASE_LIMITS.logline}
            onChange={(event) => set("logline")(event.target.value)}
            {...aria("logline")}
          />
          <FieldError id={`${idPrefix}-logline-error`} message={errors.logline} />
        </div>
        <div className="grid gap-2">
          <Label htmlFor={`${idPrefix}-style`}>{t("showcase.publish.fieldStyle")}</Label>
          <Input
            id={`${idPrefix}-style`}
            className={FIELD_CLASS}
            value={draft.style}
            maxLength={FLOW_SHOWCASE_LIMITS.style}
            onChange={(event) => set("style")(event.target.value)}
            {...aria("style")}
          />
          <FieldError id={`${idPrefix}-style-error`} message={errors.style} />
        </div>
        <div className="grid gap-2">
          <Label htmlFor={`${idPrefix}-learnPoints`}>{t("showcase.publish.fieldLearn")}</Label>
          <Textarea
            id={`${idPrefix}-learnPoints`}
            className={TEXTAREA_CLASS}
            rows={4}
            value={draft.learnPoints}
            onChange={(event) => set("learnPoints")(event.target.value)}
            {...aria("learnPoints", `${idPrefix}-learn-hint`)}
          />
          <FieldError id={`${idPrefix}-learnPoints-error`} message={errors.learnPoints} />
          <p id={`${idPrefix}-learn-hint`} className="text-xs text-muted-foreground">
            {t("showcase.publish.learnHint", { count: MAX_FLOW_SHOWCASE_LEARN_POINTS })}
          </p>
        </div>
      </div>
    </fieldset>
  );
}

function MediaChoiceGroup({
  id,
  label,
  hint,
  empty,
  error,
  nodes,
  selectedId,
  mediaType,
  disabled,
  onSelect,
}: {
  id: string;
  label: string;
  hint: string;
  empty: string;
  error: string | undefined;
  nodes: NodeFlowMediaNode[];
  selectedId: string | null;
  mediaType: "video" | "image";
  disabled: boolean;
  onSelect: (node: NodeFlowMediaNode) => void;
}) {
  const { t } = useTranslation("nodeFlow");
  return (
    <fieldset
      id={id}
      // Focusable so a failed submit can move focus here even when there is nothing to pick.
      tabIndex={-1}
      aria-describedby={error ? `${id}-error` : undefined}
      className="min-w-0 rounded-lg focus-visible:outline-hidden"
    >
      <legend className="text-sm font-semibold text-foreground">{label}</legend>
      <p className="mt-1 mb-3 text-xs text-muted-foreground">{nodes.length > 0 ? hint : empty}</p>
      {nodes.length > 0 && (
        <div
          className={cn(
            "grid max-h-56 grid-cols-2 gap-2 overflow-y-auto rounded-lg p-1 sm:grid-cols-3",
            error && "ring-1 ring-destructive",
          )}
        >
          {nodes.map((node) => {
            const selected = node.id === selectedId;
            return (
              <button
                key={node.id}
                type="button"
                aria-pressed={selected}
                disabled={disabled}
                onClick={() => onSelect(node)}
                className={cn(
                  "group relative overflow-hidden rounded-lg border bg-card text-left transition-colors disabled:pointer-events-none disabled:opacity-60 focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-ring",
                  selected
                    ? "border-primary ring-1 ring-primary"
                    : "border-border hover:border-foreground/40",
                )}
              >
                <div className="relative aspect-video bg-muted/30">
                  <MediaThumbnail
                    src={node.media.url}
                    mediaType={mediaType}
                    imagePreset="assetCard"
                    videoPreset="assetCard"
                    alt=""
                    className="h-full w-full object-cover"
                    loading="lazy"
                  />
                  {selected && (
                    <CheckCircleIcon
                      aria-hidden="true"
                      weight="fill"
                      className="absolute top-1.5 right-1.5 size-5 text-primary"
                    />
                  )}
                  {mediaType === "video" && node.media.duration !== undefined && (
                    <span className="absolute right-1.5 bottom-1.5 rounded bg-background/80 px-1 text-[11px] tabular-nums backdrop-blur-sm">
                      {formatShowcaseRuntime(node.media.duration)}
                    </span>
                  )}
                </div>
                <p className="truncate px-2 py-1.5 text-xs text-foreground">
                  {node.title.trim() || t("showcase.publish.untitledNode")}
                </p>
              </button>
            );
          })}
        </div>
      )}
      <div className="mt-2 empty:hidden">
        <FieldError id={`${id}-error`} message={error} />
      </div>
    </fieldset>
  );
}

function PublishForm({
  projectId,
  document,
  ready,
  onClose,
}: Omit<FlowShowcasePublishDialogProps, "open" | "onOpenChange"> & { onClose: () => void }) {
  const { t } = useTranslation("nodeFlow");
  const navigate = useNavigate();
  const publish = usePublishFlowShowcase();
  const idPrefix = useId();
  const formRef = useRef<HTMLFormElement>(null);
  const [videos] = useState(() => listPublishableVideos(document));
  const [images] = useState(() => listPublishableImages(document));
  const [film, setFilm] = useState(() => pickDefaultFilmNode(videos));
  const [cover, setCover] = useState<NodeFlowMediaNode | null>(() =>
    pickDefaultCoverNode(images, deriveShowcaseAspectRatio(film?.media.width, film?.media.height)),
  );
  const [en, setEn] = useState<ShowcaseCopyDraft>(EMPTY_SHOWCASE_COPY_DRAFT);
  const [zh, setZh] = useState<ShowcaseCopyDraft>(EMPTY_SHOWCASE_COPY_DRAFT);
  const [autoRuntime, setAutoRuntime] = useState(() =>
    String(runtimeSecondsFromDuration(film?.media.duration) ?? ""),
  );
  const [runtime, setRuntime] = useState(autoRuntime);
  const [pickedRatio, setPickedRatio] = useState(DEFAULT_ASPECT_RATIO);
  const [errors, setErrors] = useState<ShowcaseFormError[]>([]);
  const [failed, setFailed] = useState(false);

  const derivedRatio = deriveShowcaseAspectRatio(film?.media.width, film?.media.height);
  const aspectRatio = derivedRatio ?? pickedRatio;
  const runtimeSeconds = Number(runtime);
  const busy = publish.isPending;
  const disabled = busy || !ready;

  const idOf = (field: ShowcaseFormField) => `${idPrefix}-${fieldSuffix(field)}`;
  const messageFor = (field: ShowcaseFormField): string | undefined => {
    const found = errors.find((item) => item.field === field);
    if (!found) return undefined;
    return t(`showcase.publish.errors.${found.error}`, {
      count: getShowcasePublishErrorLimit(found.error) ?? undefined,
    });
  };
  const copyErrors = (locale: "en" | "zh") => ({
    title: messageFor(`${locale}.title`),
    logline: messageFor(`${locale}.logline`),
    style: messageFor(`${locale}.style`),
    learnPoints: messageFor(`${locale}.learnPoints`),
  });
  const clearError = (field: ShowcaseFormField) =>
    setErrors((current) =>
      current.some((item) => item.field === field)
        ? current.filter((item) => item.field !== field)
        : current,
    );

  const chooseFilm = (node: NodeFlowMediaNode) => {
    setFilm(node);
    clearError("film");
    // Prefill the runtime only while it is empty or still the last auto-filled value; a number
    // the admin typed stays.
    const next = String(runtimeSecondsFromDuration(node.media.duration) ?? "");
    if (runtime === "" || runtime === autoRuntime) {
      setRuntime(next);
      clearError("runtime");
    }
    setAutoRuntime(next);
  };

  const focusField = (field: ShowcaseFormField) => {
    const target = formRef.current?.ownerDocument.getElementById(idOf(field));
    target?.focus();
  };

  const submit = async () => {
    const draft = {
      projectId,
      en,
      zh,
      filmNode: film,
      coverNode: cover,
      runtime,
      aspectRatio,
    };
    const found = collectShowcasePublishErrors(draft);
    setFailed(false);
    setErrors(found);
    const first = found[0];
    if (first) {
      focusField(first.field);
      return;
    }
    const result = buildShowcasePublishInput(draft);
    if (!result.ok) return;
    try {
      await publish.mutateAsync(result.input);
    } catch {
      setFailed(true);
      return;
    }
    // Top-centre: the canvas keeps Flow Agent, the balance and Consistency in the top-right and
    // Storyboard and Batch queue along the bottom, so the app-wide top-right toast would cover them.
    toast.success(t("showcase.publish.success"), {
      position: "top-center",
      action: {
        label: t("showcase.publish.viewTemplates"),
        onClick: () => navigate(ROUTES.FLOW_SHOWCASES),
      },
    });
    onClose();
  };

  return (
    <form
      ref={formRef}
      className="flex min-h-0 flex-1 flex-col"
      noValidate
      onSubmit={(event) => {
        event.preventDefault();
        void submit();
      }}
    >
      <div className="min-h-0 flex-1 space-y-7 overflow-y-auto px-5 py-1 sm:px-7">
        <div className="grid gap-7 md:grid-cols-2 md:gap-8">
          <CopyFields
            idPrefix={`${idPrefix}-en`}
            legend={t("showcase.publish.sectionEnglish")}
            hint={t("showcase.publish.englishHint")}
            draft={en}
            disabled={busy}
            errors={copyErrors("en")}
            onChange={setEn}
            onEdit={(field) => clearError(`en.${field}`)}
          />
          <CopyFields
            idPrefix={`${idPrefix}-zh`}
            legend={t("showcase.publish.sectionChinese")}
            hint={t("showcase.publish.chineseHint")}
            draft={zh}
            disabled={busy}
            errors={copyErrors("zh")}
            onChange={setZh}
            onEdit={(field) => clearError(`zh.${field}`)}
          />
        </div>
        <MediaChoiceGroup
          id={idOf("film")}
          label={t("showcase.publish.film")}
          hint={t("showcase.publish.filmHint")}
          empty={t("showcase.publish.noVideos")}
          error={messageFor("film")}
          nodes={videos}
          selectedId={film?.id ?? null}
          mediaType="video"
          disabled={busy}
          onSelect={chooseFilm}
        />
        <MediaChoiceGroup
          id={idOf("cover")}
          label={t("showcase.publish.cover")}
          hint={t("showcase.publish.coverHint")}
          empty={t("showcase.publish.noImages")}
          error={messageFor("cover")}
          nodes={images}
          selectedId={cover?.id ?? null}
          mediaType="image"
          disabled={busy}
          onSelect={(node) => {
            clearError("cover");
            setCover(node);
          }}
        />
        <div className="grid gap-5 pb-1 sm:grid-cols-2">
          <div className="grid content-start gap-2">
            <Label htmlFor={idOf("runtime")}>{t("showcase.publish.runtime")}</Label>
            <Input
              id={idOf("runtime")}
              className={FIELD_CLASS}
              type="number"
              inputMode="numeric"
              min={1}
              max={3600}
              step={1}
              value={runtime}
              disabled={busy}
              aria-invalid={messageFor("runtime") ? true : undefined}
              aria-describedby={
                [
                  messageFor("runtime") ? `${idOf("runtime")}-error` : null,
                  Number.isInteger(runtimeSeconds) && runtimeSeconds > 0
                    ? `${idOf("runtime")}-hint`
                    : null,
                ]
                  .filter(Boolean)
                  .join(" ") || undefined
              }
              onChange={(event) => {
                clearError("runtime");
                setRuntime(event.target.value);
              }}
            />
            <FieldError id={`${idOf("runtime")}-error`} message={messageFor("runtime")} />
            {Number.isInteger(runtimeSeconds) && runtimeSeconds > 0 && (
              <p id={`${idOf("runtime")}-hint`} className="text-xs text-muted-foreground">
                {t("showcase.publish.runtimeHint", {
                  time: formatShowcaseRuntime(runtimeSeconds),
                })}
              </p>
            )}
          </div>
          <div className="grid content-start gap-2">
            <Label htmlFor={idOf("aspectRatio")}>{t("showcase.publish.aspectRatio")}</Label>
            {derivedRatio ? (
              <p
                id={idOf("aspectRatio")}
                className="flex h-10 items-center text-sm text-foreground"
              >
                {t("showcase.publish.aspectRatioDerived", { ratio: derivedRatio })}
              </p>
            ) : (
              <Select value={pickedRatio} onValueChange={setPickedRatio} disabled={busy}>
                <SelectTrigger id={idOf("aspectRatio")} className="h-10 rounded-lg bg-card px-3">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {FLOW_SHOWCASE_ASPECT_RATIOS.map((ratio) => (
                    <SelectItem key={ratio} value={ratio}>
                      {ratio}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            )}
          </div>
        </div>
      </div>
      <div className="shrink-0 space-y-3 border-t border-border px-5 py-4 sm:px-7">
        {(errors.length > 0 || failed) && (
          <p role="alert" className="text-sm text-destructive">
            {failed ? t("showcase.publish.failed") : t("showcase.publish.fixErrors")}
          </p>
        )}
        {!ready && (
          <p role="status" className="text-sm text-muted-foreground">
            {t("showcase.publish.unsavedHint")}
          </p>
        )}
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between sm:gap-4">
          <p className="text-xs text-muted-foreground">{t("showcase.publish.visibilityHint")}</p>
          <div className="flex shrink-0 justify-end gap-2">
            <Button type="button" variant="ghost" disabled={busy} onClick={onClose}>
              {t("showcase.publish.cancel")}
            </Button>
            <Button type="submit" disabled={disabled}>
              {busy ? t("showcase.publish.submitting") : t("showcase.publish.submit")}
            </Button>
          </div>
        </div>
      </div>
    </form>
  );
}
