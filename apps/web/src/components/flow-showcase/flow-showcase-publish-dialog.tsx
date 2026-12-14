import { CheckCircleIcon } from "@phosphor-icons/react";
import { MAX_FLOW_SHOWCASE_LEARN_POINTS, type NodeFlowDocument } from "@repo/shared";
import { useId, useState } from "react";
import { useTranslation } from "react-i18next";
import { useNavigate } from "react-router";
import { toast } from "sonner";
import { MediaThumbnail } from "@/components/common/media-thumbnail";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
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
} from "@/lib/flow-showcase";
import { ROUTES } from "@/lib/routes";
import { cn } from "@/lib/utils";

const DEFAULT_ASPECT_RATIO = "16:9";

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
        className="max-h-[calc(100dvh-2rem)] w-[calc(100%-2rem)] max-w-3xl gap-0 overflow-y-auto p-5 sm:p-7"
        closeLabel={t("showcase.detail.close")}
      >
        <DialogHeader className="mb-5 pr-8 text-left">
          <DialogTitle className="text-xl font-semibold">{t("showcase.publish.title")}</DialogTitle>
          <DialogDescription>{t("showcase.publish.description")}</DialogDescription>
        </DialogHeader>
        <PublishForm {...form} onClose={() => onOpenChange(false)} />
      </DialogContent>
    </Dialog>
  );
}

function CopyFields({
  idPrefix,
  legend,
  hint,
  draft,
  disabled,
  onChange,
}: {
  idPrefix: string;
  legend: string;
  hint?: string;
  draft: ShowcaseCopyDraft;
  disabled: boolean;
  onChange: (next: ShowcaseCopyDraft) => void;
}) {
  const { t } = useTranslation("nodeFlow");
  const set = (key: keyof ShowcaseCopyDraft) => (value: string) =>
    onChange({ ...draft, [key]: value });
  return (
    <fieldset className="min-w-0 space-y-3" disabled={disabled}>
      <legend className="mb-1 text-sm font-semibold text-foreground">{legend}</legend>
      {hint && <p className="-mt-1 text-xs text-muted-foreground">{hint}</p>}
      <div className="space-y-1.5">
        <Label htmlFor={`${idPrefix}-title`}>{t("showcase.publish.fieldTitle")}</Label>
        <Input
          id={`${idPrefix}-title`}
          value={draft.title}
          maxLength={FLOW_SHOWCASE_LIMITS.title}
          onChange={(event) => set("title")(event.target.value)}
        />
      </div>
      <div className="space-y-1.5">
        <Label htmlFor={`${idPrefix}-logline`}>{t("showcase.publish.fieldLogline")}</Label>
        <Textarea
          id={`${idPrefix}-logline`}
          rows={3}
          value={draft.logline}
          maxLength={FLOW_SHOWCASE_LIMITS.logline}
          onChange={(event) => set("logline")(event.target.value)}
        />
      </div>
      <div className="space-y-1.5">
        <Label htmlFor={`${idPrefix}-style`}>{t("showcase.publish.fieldStyle")}</Label>
        <Input
          id={`${idPrefix}-style`}
          value={draft.style}
          maxLength={FLOW_SHOWCASE_LIMITS.style}
          onChange={(event) => set("style")(event.target.value)}
        />
      </div>
      <div className="space-y-1.5">
        <Label htmlFor={`${idPrefix}-learn`}>{t("showcase.publish.fieldLearn")}</Label>
        <Textarea
          id={`${idPrefix}-learn`}
          rows={4}
          value={draft.learnPoints}
          aria-describedby={`${idPrefix}-learn-hint`}
          onChange={(event) => set("learnPoints")(event.target.value)}
        />
        <p id={`${idPrefix}-learn-hint`} className="text-xs text-muted-foreground">
          {t("showcase.publish.learnHint", { count: MAX_FLOW_SHOWCASE_LEARN_POINTS })}
        </p>
      </div>
    </fieldset>
  );
}

function MediaChoiceGroup({
  label,
  hint,
  empty,
  nodes,
  selectedId,
  mediaType,
  disabled,
  onSelect,
}: {
  label: string;
  hint: string;
  empty: string;
  nodes: NodeFlowMediaNode[];
  selectedId: string | null;
  mediaType: "video" | "image";
  disabled: boolean;
  onSelect: (node: NodeFlowMediaNode) => void;
}) {
  const { t } = useTranslation("nodeFlow");
  return (
    <fieldset className="min-w-0 space-y-2">
      <legend className="text-sm font-semibold text-foreground">{label}</legend>
      <p className="text-xs text-muted-foreground">{nodes.length > 0 ? hint : empty}</p>
      {nodes.length > 0 && (
        <div className="grid max-h-56 grid-cols-2 gap-2 overflow-y-auto p-1 sm:grid-cols-3">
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
  const [videos] = useState(() => listPublishableVideos(document));
  const [images] = useState(() => listPublishableImages(document));
  const [film, setFilm] = useState(() => pickDefaultFilmNode(videos));
  const [cover, setCover] = useState<NodeFlowMediaNode | null>(() =>
    pickDefaultCoverNode(images, deriveShowcaseAspectRatio(film?.media.width, film?.media.height)),
  );
  const [en, setEn] = useState<ShowcaseCopyDraft>(EMPTY_SHOWCASE_COPY_DRAFT);
  const [zh, setZh] = useState<ShowcaseCopyDraft>(EMPTY_SHOWCASE_COPY_DRAFT);
  const [runtime, setRuntime] = useState(() =>
    String(runtimeSecondsFromDuration(film?.media.duration) ?? ""),
  );
  const [pickedRatio, setPickedRatio] = useState(DEFAULT_ASPECT_RATIO);
  const [error, setError] = useState<string | null>(null);

  const derivedRatio = deriveShowcaseAspectRatio(film?.media.width, film?.media.height);
  const aspectRatio = derivedRatio ?? pickedRatio;
  const runtimeSeconds = Number(runtime);
  const busy = publish.isPending;
  const disabled = busy || !ready;

  const chooseFilm = (node: NodeFlowMediaNode) => {
    setFilm(node);
    setRuntime(String(runtimeSecondsFromDuration(node.media.duration) ?? ""));
  };

  const submit = async () => {
    const result = buildShowcasePublishInput({
      projectId,
      en,
      zh,
      filmNode: film,
      coverNode: cover,
      runtime,
      aspectRatio,
    });
    if (!result.ok) {
      const message = t(`showcase.publish.errors.${result.error}`, {
        count: getShowcasePublishErrorLimit(result.error) ?? undefined,
      });
      setError(
        result.locale === "en"
          ? t("showcase.publish.errors.english", { message })
          : result.locale === "zh-CN"
            ? t("showcase.publish.errors.chinese", { message })
            : message,
      );
      return;
    }
    setError(null);
    try {
      await publish.mutateAsync(result.input);
    } catch {
      setError(t("showcase.publish.failed"));
      return;
    }
    toast.success(t("showcase.publish.success"), {
      action: {
        label: t("showcase.publish.viewTemplates"),
        onClick: () => navigate(ROUTES.FLOW_SHOWCASES),
      },
    });
    onClose();
  };

  return (
    <form
      className="space-y-6"
      noValidate
      onSubmit={(event) => {
        event.preventDefault();
        void submit();
      }}
    >
      <div className="grid gap-6 md:grid-cols-2 md:gap-8">
        <CopyFields
          idPrefix={`${idPrefix}-en`}
          legend={t("showcase.publish.sectionEnglish")}
          draft={en}
          disabled={busy}
          onChange={setEn}
        />
        <CopyFields
          idPrefix={`${idPrefix}-zh`}
          legend={t("showcase.publish.sectionChinese")}
          hint={t("showcase.publish.chineseHint")}
          draft={zh}
          disabled={busy}
          onChange={setZh}
        />
      </div>
      <MediaChoiceGroup
        label={t("showcase.publish.film")}
        hint={t("showcase.publish.filmHint")}
        empty={t("showcase.publish.noVideos")}
        nodes={videos}
        selectedId={film?.id ?? null}
        mediaType="video"
        disabled={busy}
        onSelect={chooseFilm}
      />
      <MediaChoiceGroup
        label={t("showcase.publish.cover")}
        hint={t("showcase.publish.coverHint")}
        empty={t("showcase.publish.noImages")}
        nodes={images}
        selectedId={cover?.id ?? null}
        mediaType="image"
        disabled={busy}
        onSelect={setCover}
      />
      <div className="grid gap-4 sm:grid-cols-2">
        <div className="space-y-1.5">
          <Label htmlFor={`${idPrefix}-runtime`}>{t("showcase.publish.runtime")}</Label>
          <Input
            id={`${idPrefix}-runtime`}
            type="number"
            inputMode="numeric"
            min={1}
            max={3600}
            step={1}
            value={runtime}
            disabled={busy}
            onChange={(event) => setRuntime(event.target.value)}
          />
          {Number.isInteger(runtimeSeconds) && runtimeSeconds > 0 && (
            <p className="text-xs text-muted-foreground">
              {t("showcase.publish.runtimeHint", { time: formatShowcaseRuntime(runtimeSeconds) })}
            </p>
          )}
        </div>
        <div className="space-y-1.5">
          <Label htmlFor={`${idPrefix}-ratio`}>{t("showcase.publish.aspectRatio")}</Label>
          {derivedRatio ? (
            <p id={`${idPrefix}-ratio`} className="flex h-9 items-center text-sm text-foreground">
              {t("showcase.publish.aspectRatioDerived", { ratio: derivedRatio })}
            </p>
          ) : (
            <Select value={pickedRatio} onValueChange={setPickedRatio} disabled={busy}>
              <SelectTrigger id={`${idPrefix}-ratio`}>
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
      <p className="text-xs text-muted-foreground">{t("showcase.publish.visibilityHint")}</p>
      {!ready && (
        <p role="status" className="text-sm text-muted-foreground">
          {t("showcase.publish.unsavedHint")}
        </p>
      )}
      {error && (
        <p role="alert" className="text-sm text-destructive">
          {error}
        </p>
      )}
      <DialogFooter className="gap-2 sm:gap-2">
        <Button type="button" variant="ghost" disabled={busy} onClick={onClose}>
          {t("showcase.publish.cancel")}
        </Button>
        <Button type="submit" disabled={disabled}>
          {busy ? t("showcase.publish.submitting") : t("showcase.publish.submit")}
        </Button>
      </DialogFooter>
    </form>
  );
}
