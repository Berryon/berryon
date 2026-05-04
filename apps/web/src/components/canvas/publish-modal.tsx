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
import { Textarea } from "@/components/ui/textarea";
import { usePublishExploreWork } from "@/hooks/use-explore";
import { getExploreWorkRoute } from "@/lib/routes";
import { cn } from "@/lib/utils";
import { selectGenerationTasks, useGenerationTaskStore } from "@/stores/use-generation-task-store";
import { CheckIcon, SpinnerGapIcon } from "@phosphor-icons/react";
import type {
  ExplorePromptVisibility,
  ExploreReferencesVisibility,
  PublishExploreAssetSelection,
  PublishExploreWork,
} from "@repo/shared";
import type { WheelEvent } from "react";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { useNavigate } from "react-router-dom";
import { toast } from "sonner";
import { useShallow } from "zustand/react/shallow";
import { PublishTaskList } from "./publish-task-list";
import {
  getDefaultCoverMediaId,
  parsePublishTags,
  togglePublishAsset,
} from "./publish-task-list-utils";

interface PublishModalProps {
  projectId: string;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

function preventHorizontalSwipeNavigation(event: WheelEvent<HTMLElement>) {
  if (event.deltaX > 0) {
    event.preventDefault();
  }
}

function ToggleRow({
  label,
  description,
  checked,
  onCheckedChange,
}: {
  label: string;
  description: string;
  checked: boolean;
  onCheckedChange: (checked: boolean) => void;
}) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      onClick={() => onCheckedChange(!checked)}
      className="flex w-full items-center justify-between gap-4 rounded-xl border border-border/80 bg-card/70 px-3 py-3 text-left transition-colors hover:bg-accent/70 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
    >
      <span>
        <span className="block text-sm font-medium text-foreground">{label}</span>
        <span className="mt-1 block text-xs leading-5 text-muted-foreground">{description}</span>
      </span>
      <span
        className={cn(
          "relative h-6 w-10 shrink-0 rounded-full border transition-colors",
          checked ? "border-primary bg-primary" : "border-border bg-muted",
        )}
        aria-hidden="true"
      >
        <span
          className={cn(
            "absolute top-1/2 h-4 w-4 -translate-y-1/2 rounded-full bg-background transition-transform",
            checked ? "translate-x-[18px]" : "translate-x-1",
          )}
        />
      </span>
    </button>
  );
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
      <div className="grid grid-cols-2 gap-1 rounded-xl border border-border/80 bg-card/70 p-1">
        {options.map((option) => (
          <button
            key={option.value}
            type="button"
            aria-pressed={value === option.value}
            onClick={() => onChange(option.value as TValue)}
            className={cn(
              "inline-flex h-8 items-center justify-center rounded-lg text-xs font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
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

export function PublishModal({ projectId, open, onOpenChange }: PublishModalProps) {
  const { t } = useTranslation("canvas");
  const navigate = useNavigate();
  const tasks = useGenerationTaskStore(useShallow(selectGenerationTasks));
  const browseProjectTasks = useGenerationTaskStore((state) => state.browseProjectTasks);
  const publishMutation = usePublishExploreWork();
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [category, setCategory] = useState("");
  const [tagsInput, setTagsInput] = useState("");
  const [promptVisibility, setPromptVisibility] = useState<ExplorePromptVisibility>("public");
  const [referencesVisibility, setReferencesVisibility] =
    useState<ExploreReferencesVisibility>("hidden");
  const [remixAllowed, setRemixAllowed] = useState(true);
  const [selectedAssets, setSelectedAssets] = useState<PublishExploreAssetSelection[]>([]);
  const [isLoadingTasks, setIsLoadingTasks] = useState(false);
  const loadRequestIdRef = useRef(0);

  const projectTasks = useMemo(
    () => tasks.filter((task) => task.projectId === projectId),
    [projectId, tasks],
  );
  const selectedCount = selectedAssets.length;
  const canSubmit = title.trim().length > 0 && selectedCount > 0 && !publishMutation.isPending;

  useEffect(() => {
    if (!open) {
      return;
    }

    const requestId = loadRequestIdRef.current + 1;
    loadRequestIdRef.current = requestId;
    let isStale = false;

    setTitle("");
    setDescription("");
    setCategory("");
    setTagsInput("");
    setPromptVisibility("public");
    setReferencesVisibility("hidden");
    setRemixAllowed(true);
    setSelectedAssets([]);
    setIsLoadingTasks(true);

    async function loadAllTaskPages() {
      let cursor: string | null = null;

      do {
        const result = await browseProjectTasks(projectId, cursor);
        if (isStale || loadRequestIdRef.current !== requestId) {
          return;
        }
        cursor = result.nextCursor;
      } while (cursor);
    }

    loadAllTaskPages()
      .catch((error) => {
        if (isStale || loadRequestIdRef.current !== requestId) {
          return;
        }
        console.error("Failed to load publishable generation tasks", error);
        toast.error(t("publish.loadFailed"));
      })
      .finally(() => {
        if (!isStale && loadRequestIdRef.current === requestId) {
          setIsLoadingTasks(false);
        }
      });

    return () => {
      isStale = true;
    };
  }, [browseProjectTasks, open, projectId, t]);

  const handleToggleAsset = useCallback(
    (taskId: string, mediaId: string) => {
      setSelectedAssets((current) => togglePublishAsset(projectTasks, current, taskId, mediaId));
    },
    [projectTasks],
  );

  const handleSubmit = async () => {
    if (!canSubmit) {
      return;
    }

    const payload: PublishExploreWork = {
      projectId,
      title: title.trim(),
      description: description.trim() || undefined,
      category: category.trim() || undefined,
      tags: parsePublishTags(tagsInput),
      promptVisibility,
      referencesVisibility,
      remixAllowed,
      selectedAssets,
      coverMediaId: getDefaultCoverMediaId(selectedAssets),
    };

    try {
      const response = await publishMutation.mutateAsync(payload);
      toast.success(t("publish.success"));
      onOpenChange(false);
      navigate(getExploreWorkRoute(response.work.slug));
    } catch (error) {
      console.error("Failed to publish explore work", error);
      toast.error(error instanceof Error ? error.message : t("publish.failed"));
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent
        style={{ zIndex: 400 }}
        className="flex max-h-[86vh] w-[min(94vw,1040px)] flex-col gap-0 overflow-hidden border border-border bg-[rgba(17,17,20,0.94)] p-0 text-foreground shadow-[0_28px_70px_rgba(0,0,0,0.42)] backdrop-blur-xl sm:max-w-none"
      >
        <DialogHeader className="border-b border-border/80 px-5 py-4 text-left">
          <DialogTitle className="text-base">{t("publish.title")}</DialogTitle>
          <DialogDescription className="max-w-2xl text-sm leading-6">
            {t("publish.description")}
          </DialogDescription>
        </DialogHeader>

        <div
          className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-5 py-4"
          onWheel={preventHorizontalSwipeNavigation}
        >
          <div className="grid gap-5 lg:grid-cols-[320px_minmax(0,1fr)]">
            <div className="space-y-4">
              <div className="space-y-2">
                <Label htmlFor="publish-title">{t("publish.fields.title")}</Label>
                <Input
                  id="publish-title"
                  value={title}
                  onChange={(event) => setTitle(event.target.value)}
                  placeholder={t("publish.placeholders.title")}
                  maxLength={120}
                  className="h-10 rounded-xl bg-background"
                />
              </div>

              <div className="space-y-2">
                <Label htmlFor="publish-description">{t("publish.fields.description")}</Label>
                <Textarea
                  id="publish-description"
                  value={description}
                  onChange={(event) => setDescription(event.target.value)}
                  placeholder={t("publish.placeholders.description")}
                  maxLength={500}
                  className="min-h-24 rounded-xl bg-background"
                />
              </div>

              <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-1">
                <div className="space-y-2">
                  <Label htmlFor="publish-category">{t("publish.fields.category")}</Label>
                  <Input
                    id="publish-category"
                    value={category}
                    onChange={(event) => setCategory(event.target.value)}
                    placeholder={t("publish.placeholders.category")}
                    maxLength={80}
                    className="h-10 rounded-xl bg-background"
                  />
                </div>
                <div className="space-y-2">
                  <Label htmlFor="publish-tags">{t("publish.fields.tags")}</Label>
                  <Input
                    id="publish-tags"
                    value={tagsInput}
                    onChange={(event) => setTagsInput(event.target.value)}
                    placeholder={t("publish.placeholders.tags")}
                    className="h-10 rounded-xl bg-background"
                  />
                </div>
              </div>

              <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-1">
                <VisibilityControl
                  label={t("publish.promptVisibility")}
                  value={promptVisibility}
                  onChange={setPromptVisibility}
                />
                <VisibilityControl
                  label={t("publish.referencesVisibility")}
                  value={referencesVisibility}
                  onChange={setReferencesVisibility}
                />
              </div>

              <ToggleRow
                label={t("publish.remixAllowed")}
                description={t("publish.remixAllowedDescription")}
                checked={remixAllowed}
                onCheckedChange={setRemixAllowed}
              />
            </div>

            <div className="min-w-0 space-y-3">
              <div className="flex items-center justify-between gap-3">
                <h3 className="text-sm font-medium text-foreground">
                  {t("publish.taskListTitle")}
                </h3>
                <span className="shrink-0 text-xs text-muted-foreground">
                  {t("publish.selectedCount", { count: selectedCount })}
                </span>
              </div>
              {isLoadingTasks ? (
                <div className="flex min-h-48 items-center justify-center rounded-xl border border-border/80 bg-card/60 text-sm text-muted-foreground">
                  <SpinnerGapIcon className="mr-2 h-4 w-4 animate-spin" />
                  {t("publish.loadingTasks")}
                </div>
              ) : (
                <PublishTaskList
                  tasks={projectTasks}
                  selectedAssets={selectedAssets}
                  onToggleAsset={handleToggleAsset}
                />
              )}
            </div>
          </div>
        </div>

        <DialogFooter className="border-t border-border/80 px-5 py-4">
          <Button type="button" variant="ghost" onClick={() => onOpenChange(false)}>
            {t("publish.cancel")}
          </Button>
          <Button type="button" disabled={!canSubmit} onClick={handleSubmit}>
            {publishMutation.isPending ? (
              <SpinnerGapIcon className="h-4 w-4 animate-spin" aria-hidden="true" />
            ) : null}
            {t("publish.publishSelected")}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
