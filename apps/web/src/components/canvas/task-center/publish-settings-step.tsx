import { ArrowLeftIcon, CheckIcon } from "@phosphor-icons/react";
import type {
  ExplorePromptVisibility,
  ExploreReferencesVisibility,
  PublishExploreAssetSelection,
} from "@repo/shared";
import { useTranslation } from "react-i18next";
import { MediaThumbnail } from "@/components/common/media-thumbnail";
import { Button } from "@/components/ui/button";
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
import { useExploreCategories } from "@/hooks/use-explore";
import { cn } from "@/lib/utils";
import type { CanvasGenerationTask } from "@/stores/use-generation-task-store";
import { getGenerationTaskTitle } from "../generation-task-panel-utils";
import { PendingActionLabel } from "../pending-action-label";
import { getTaskResult } from "./task-center-utils";

export interface PublishDraft {
  title: string;
  description: string;
  publicCategorySlug: string;
  promptVisibility: ExplorePromptVisibility;
  referencesVisibility: ExploreReferencesVisibility;
  remixAllowed: boolean;
}

function getExploreCategoryLabelKey(categorySlug: string) {
  return `projects:explore.categories.${categorySlug}.label`;
}

function VisibilityControl<TValue extends ExplorePromptVisibility | ExploreReferencesVisibility>({
  label,
  value,
  onChange,
}: {
  label: string;
  value: TValue;
  onChange: (value: TValue) => void;
}) {
  const { t } = useTranslation("canvas");
  const options = [
    { value: "public", label: t("publish.visibility.public") },
    { value: "hidden", label: t("publish.visibility.hidden") },
  ] as const;

  return (
    <div className="space-y-2">
      <Label className="text-xs text-muted-foreground">{label}</Label>
      <div className="grid grid-cols-2 gap-1 rounded-lg border border-border bg-card/70 p-1">
        {options.map((option) => (
          <button
            key={option.value}
            type="button"
            aria-pressed={value === option.value}
            onClick={() => onChange(option.value as TValue)}
            className={cn(
              "inline-flex h-8 items-center justify-center gap-1 rounded-md text-xs font-medium transition-colors focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-ring",
              value === option.value
                ? "bg-primary text-primary-foreground"
                : "text-muted-foreground hover:bg-accent hover:text-foreground",
            )}
          >
            {value === option.value ? <CheckIcon className="h-3.5 w-3.5" /> : null}
            {option.label}
          </button>
        ))}
      </div>
    </div>
  );
}

function SelectedMediaPreview({
  tasks,
  selectedAssets,
}: {
  tasks: CanvasGenerationTask[];
  selectedAssets: PublishExploreAssetSelection[];
}) {
  const { t } = useTranslation("canvas");
  const selectedItems = selectedAssets
    .map((asset) => {
      const task = tasks.find((candidate) => candidate.id === asset.taskId);
      const result = task ? getTaskResult(task, asset.mediaId) : null;
      return task && result ? { task, result } : null;
    })
    .filter((item): item is NonNullable<typeof item> => Boolean(item));

  return (
    <div className="min-h-0 rounded-lg border border-border bg-card/70 p-3">
      <div className="flex items-center justify-between gap-3">
        <h3 className="text-sm font-medium text-foreground">{t("publish.selectedMedia")}</h3>
        <span className="text-xs text-muted-foreground">
          {t("publish.selectedCount", { count: selectedItems.length })}
        </span>
      </div>
      <div className="mt-3 grid max-h-[54vh] grid-cols-2 items-start gap-2 overflow-y-auto pr-1">
        {selectedItems.map(({ task, result }, index) => {
          const title = getGenerationTaskTitle(task, {
            upscale: (factor) => t("rail.taskDetail.labels.upscale", { factor }),
            angle: t("rail.taskDetail.labels.angle"),
            bgRemove: t("rail.taskDetail.labels.bgRemove"),
            vectorize: t("rail.taskDetail.labels.vectorize"),
            expand: t("rail.taskDetail.labels.expand"),
            untitled: t("rail.taskDetail.labels.untitled"),
          });

          return (
            <div
              key={`${task.id}-${result.mediaId}`}
              className="overflow-hidden rounded-lg border border-border bg-background"
            >
              <MediaThumbnail
                src={result.url}
                mediaType={result.mediaType}
                coverSrc={result.coverUrl}
                imagePreset="thumb"
                videoPreset="thumb"
                alt=""
                className="block h-auto w-full bg-muted/30"
                loading="lazy"
                decoding="async"
              />
              <div className="p-2">
                <div className="text-[10px] text-muted-foreground">
                  {t("rail.preview.counter", { current: index + 1, total: selectedItems.length })}
                </div>
                <p className="mt-1 line-clamp-2 text-[11px] leading-4 text-foreground">{title}</p>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}

export function PublishSettingsStep({
  tasks,
  selectedAssets,
  draft,
  onDraftChange,
  onBack,
  onSubmit,
  canSubmit,
  isSubmitting,
}: {
  tasks: CanvasGenerationTask[];
  selectedAssets: PublishExploreAssetSelection[];
  draft: PublishDraft;
  onDraftChange: (draft: PublishDraft) => void;
  onBack: () => void;
  onSubmit: () => void;
  canSubmit: boolean;
  isSubmitting: boolean;
}) {
  const { t } = useTranslation(["canvas", "projects"]);
  const {
    data: categoriesData,
    isPending: categoriesPending,
    isError: categoriesError,
  } = useExploreCategories();
  const categories = categoriesData?.categories ?? [];
  let categoryPlaceholder = t("publish.placeholders.category");
  if (categoriesPending) {
    categoryPlaceholder = t("publish.loadingCategories");
  } else if (categoriesError) {
    categoryPlaceholder = t("publish.categoryLoadFailed");
  } else if (categories.length === 0) {
    categoryPlaceholder = t("publish.noCategories");
  }
  const categoryDisabled = categoriesPending || categoriesError || categories.length === 0;
  const updateDraft = <TKey extends keyof PublishDraft>(key: TKey, value: PublishDraft[TKey]) => {
    onDraftChange({ ...draft, [key]: value });
  };

  return (
    <div className="grid min-h-0 flex-1 gap-5 overflow-y-auto p-5 lg:grid-cols-[minmax(0,420px)_minmax(0,1fr)]">
      <SelectedMediaPreview tasks={tasks} selectedAssets={selectedAssets} />

      <div className="space-y-4">
        <div className="space-y-2">
          <Label htmlFor="publish-title">{t("publish.fields.title")}</Label>
          <Input
            id="publish-title"
            value={draft.title}
            onChange={(event) => updateDraft("title", event.target.value)}
            placeholder={t("publish.placeholders.title")}
            maxLength={120}
            className="h-10 bg-background"
          />
        </div>

        <div className="space-y-2">
          <Label htmlFor="publish-description">{t("publish.fields.description")}</Label>
          <Textarea
            id="publish-description"
            value={draft.description}
            onChange={(event) => updateDraft("description", event.target.value)}
            placeholder={t("publish.placeholders.description")}
            maxLength={500}
            className="min-h-24 bg-background"
          />
        </div>

        <div className="space-y-2">
          <Label htmlFor="publish-category">{t("publish.fields.category")}</Label>
          <Select
            value={draft.publicCategorySlug || undefined}
            onValueChange={(value) => updateDraft("publicCategorySlug", value)}
            disabled={categoryDisabled || isSubmitting}
          >
            <SelectTrigger id="publish-category" className="h-10 bg-background">
              <SelectValue placeholder={categoryPlaceholder} />
            </SelectTrigger>
            <SelectContent>
              {categories.map((category) => (
                <SelectItem key={category.slug} value={category.slug}>
                  {t(getExploreCategoryLabelKey(category.slug))}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>

        <div className="grid gap-3 sm:grid-cols-2">
          <VisibilityControl
            label={t("publish.promptVisibility")}
            value={draft.promptVisibility}
            onChange={(value) => updateDraft("promptVisibility", value)}
          />
          <VisibilityControl
            label={t("publish.referencesVisibility")}
            value={draft.referencesVisibility}
            onChange={(value) => updateDraft("referencesVisibility", value)}
          />
        </div>

        <button
          type="button"
          role="switch"
          aria-checked={draft.remixAllowed}
          onClick={() => updateDraft("remixAllowed", !draft.remixAllowed)}
          className="flex w-full items-center justify-between gap-4 rounded-lg border border-border bg-card/70 px-3 py-3 text-left transition-colors hover:bg-accent/70 focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-ring"
        >
          <span>
            <span className="block text-sm font-medium text-foreground">
              {t("publish.remixAllowed")}
            </span>
            <span className="mt-1 block text-xs leading-5 text-muted-foreground">
              {t("publish.remixAllowedDescription")}
            </span>
          </span>
          <span
            className={cn(
              "relative h-6 w-10 shrink-0 rounded-full border transition-colors",
              draft.remixAllowed ? "border-primary bg-primary" : "border-border bg-muted",
            )}
            aria-hidden="true"
          >
            <span
              className={cn(
                "absolute top-1/2 h-4 w-4 -translate-y-1/2 rounded-full bg-background transition-transform",
                draft.remixAllowed ? "translate-x-[18px]" : "translate-x-1",
              )}
            />
          </span>
        </button>

        <div className="flex items-center justify-end gap-2 border-t border-border pt-4">
          <Button type="button" variant="ghost" onClick={onBack}>
            <ArrowLeftIcon className="h-3.5 w-3.5" />
            {t("publish.backToSelection")}
          </Button>
          <Button type="button" aria-busy={isSubmitting} disabled={!canSubmit} onClick={onSubmit}>
            <PendingActionLabel
              pending={isSubmitting}
              label={t("publish.publishSelected")}
              withOrbit
            />
          </Button>
        </div>
      </div>
    </div>
  );
}
