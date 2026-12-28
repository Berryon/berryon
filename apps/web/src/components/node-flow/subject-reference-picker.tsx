import { ArrowDownIcon, ArrowUpIcon, XIcon } from "@phosphor-icons/react";
import { MAX_SUBJECT_REFS, type SubjectRef } from "@repo/shared";
import { useQuery } from "@tanstack/react-query";
import { type ReactElement, type ReactNode, useState } from "react";
import { useTranslation } from "react-i18next";
import { CdnImage } from "@/components/common/cdn-image";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { quietApi, unwrap } from "@/lib/api";
import { useSession } from "@/lib/auth-client";
import { nodeFlowVideoThumbnailUrl } from "@/lib/node-flow-video-thumbnail";
import { cn } from "@/lib/utils";
import { nodeFlowWheelGuard } from "./wheel-guard";

export interface SubjectReferencePickerProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  initialRefs: SubjectRef[];
  canvasRefs: SubjectRef[];
  maxRefs?: number;
  onConfirm: (refs: SubjectRef[]) => void;
}

const MEDIA_LABEL_KEYS = { image: "media.image", video: "media.video" } as const;

function normalizeMaxRefs(maxRefs: number | undefined): number {
  if (maxRefs === undefined || !Number.isFinite(maxRefs) || maxRefs <= 0) {
    return MAX_SUBJECT_REFS;
  }
  return Math.min(Math.trunc(maxRefs), MAX_SUBJECT_REFS);
}

function dedupeRefs(refs: readonly SubjectRef[]): SubjectRef[] {
  const seen = new Set<string>();
  const result: SubjectRef[] = [];
  for (const ref of refs) {
    if (!ref || seen.has(ref.mediaId)) continue;
    seen.add(ref.mediaId);
    result.push({ ...ref });
  }
  return result;
}

/** Initial selection: canvas metadata wins for matching media ids; unknown library refs stay. */
function initialSelection(
  initialRefs: readonly SubjectRef[],
  canvasRefs: readonly SubjectRef[],
  max: number,
): SubjectRef[] {
  const canvasById = new Map(canvasRefs.map((ref) => [ref.mediaId, ref]));
  const seen = new Set<string>();
  const selection: SubjectRef[] = [];
  for (const ref of initialRefs) {
    if (!ref || seen.has(ref.mediaId) || selection.length >= max) continue;
    seen.add(ref.mediaId);
    const canvasRef = canvasById.get(ref.mediaId);
    selection.push({ ...(canvasRef ?? ref) });
  }
  return selection;
}

/**
 * Picker for subject reference media (AS09).
 *
 * Read-only: it never writes the canvas document, creates generation tasks or mutates assets.
 * Callers own the committed refs; this component only returns the chosen ordered subset.
 */
export function SubjectReferencePicker(props: SubjectReferencePickerProps): ReactElement | null {
  if (!props.open) return null;
  return <SubjectReferencePickerDialog {...props} />;
}

function SubjectReferencePickerDialog({
  onOpenChange,
  initialRefs,
  canvasRefs,
  maxRefs,
  onConfirm,
}: SubjectReferencePickerProps): ReactElement {
  const { t } = useTranslation("nodeFlow");
  const max = normalizeMaxRefs(maxRefs);
  const canvasSources = dedupeRefs(canvasRefs);
  const [source, setSource] = useState<"canvas" | "library">("canvas");
  const [selected, setSelected] = useState<SubjectRef[]>(() =>
    initialSelection(initialRefs, canvasSources, max),
  );
  const { data: session, isPending: sessionPending } = useSession();
  const ownerId = !sessionPending && session?.user.id ? session.user.id : null;
  const library = useQuery({
    queryKey: ["assets", "subject-reference-picker", ownerId],
    enabled: source === "library" && ownerId !== null,
    retry: false,
    networkMode: "always",
    queryFn: ({ signal }) =>
      unwrap(quietApi.api.assets.list.$post({ json: { type: "image" } }, { init: { signal } })),
  });
  const libraryRefs = dedupeRefs(
    (library.data?.items ?? []).flatMap((asset): SubjectRef[] => {
      if (asset.type !== "image" || !asset.r2Url) return [];
      return [
        {
          mediaId: asset.id,
          url: asset.r2Url,
          mediaType: "image",
          ...(typeof asset.width === "number" && asset.width > 0
            ? { width: Math.trunc(asset.width) }
            : {}),
          ...(typeof asset.height === "number" && asset.height > 0
            ? { height: Math.trunc(asset.height) }
            : {}),
        },
      ];
    }),
  );
  const atLimit = selected.length >= max;

  const selectedIndexFor = (ref: SubjectRef) =>
    selected.findIndex((item) => item.mediaId === ref.mediaId);

  const toggleRef = (ref: SubjectRef) => {
    setSelected((current) => {
      const index = current.findIndex((item) => item.mediaId === ref.mediaId);
      if (index !== -1) return current.filter((item) => item.mediaId !== ref.mediaId);
      if (current.length >= max) return current;
      return [...current, { ...ref }];
    });
  };

  const moveSelected = (index: number, delta: number) => {
    setSelected((current) => {
      const target = index + delta;
      if (index < 0 || target < 0 || index >= current.length || target >= current.length) {
        return current;
      }
      const next = [...current];
      const moved = next[index];
      const displaced = next[target];
      if (!moved || !displaced) return current;
      next[index] = displaced;
      next[target] = moved;
      return next;
    });
  };

  const removeSelected = (mediaId: string) => {
    setSelected((current) => current.filter((item) => item.mediaId !== mediaId));
  };

  const mediaLabel = (ref: SubjectRef) => t(MEDIA_LABEL_KEYS[ref.mediaType]);
  const refSummary = (ref: SubjectRef) => {
    const dimensions = ref.width && ref.height ? ` · ${ref.width}×${ref.height}` : "";
    return `${mediaLabel(ref)}${dimensions}`;
  };

  const thumbnail = (ref: SubjectRef, className: string) => {
    if (ref.mediaType === "video") {
      return (
        <video
          className={className}
          src={nodeFlowVideoThumbnailUrl(ref.url)}
          muted
          playsInline
          preload="metadata"
        />
      );
    }
    return <CdnImage className={className} src={ref.url} alt="" draggable={false} loading="lazy" />;
  };

  const renderGrid = (refs: readonly SubjectRef[], emptyLabel: string): ReactNode => {
    if (refs.length === 0) {
      return <p className="py-6 text-center text-xs text-muted-foreground">{emptyLabel}</p>;
    }
    return (
      <div
        className="grid max-h-[34dvh] grid-cols-3 content-start gap-2 overflow-y-auto overscroll-contain p-1 sm:grid-cols-4"
        role="listbox"
        aria-multiselectable="true"
        aria-label={t("subject.refs")}
      >
        {refs.map((ref) => {
          const order = selectedIndexFor(ref);
          const isSelected = order !== -1;
          const label = refSummary(ref);
          return (
            <button
              key={ref.mediaId}
              type="button"
              role="option"
              aria-selected={isSelected}
              aria-label={isSelected ? `${label} · ${order + 1}` : label}
              className={cn(
                "relative aspect-square overflow-hidden rounded-lg border border-border bg-card hover:border-ring disabled:opacity-50",
                isSelected && "border-foreground ring-1 ring-foreground",
              )}
              disabled={!isSelected && atLimit}
              title={label}
              onClick={() => toggleRef(ref)}
            >
              {thumbnail(ref, "size-full object-cover")}
              {isSelected && (
                <span
                  className="absolute top-1 right-1 grid size-5 place-items-center rounded-full bg-foreground text-[11px] text-background"
                  aria-hidden="true"
                >
                  {order + 1}
                </span>
              )}
            </button>
          );
        })}
      </div>
    );
  };

  return (
    <Dialog
      open
      onOpenChange={(next) => {
        onOpenChange(next);
      }}
    >
      <DialogContent
        ref={nodeFlowWheelGuard}
        hideCloseButton
        className="max-h-[88dvh] overflow-y-auto overscroll-contain rounded-2xl nodrag nowheel flex w-[min(920px,calc(100vw-32px))] max-w-none flex-col gap-3"
      >
        <DialogHeader>
          <DialogTitle>{t("subject.pickerTitle")}</DialogTitle>
          <DialogDescription>{t("subject.refsOrderHint")}</DialogDescription>
        </DialogHeader>
        <Tabs
          value={source}
          onValueChange={(value) => setSource(value === "library" ? "library" : "canvas")}
          className="min-h-0 flex-1 [&>[role=tablist]]:h-9"
        >
          <TabsList aria-label={t("subject.pickerTitle")}>
            <TabsTrigger value="canvas">{t("subject.pickerFromCanvas")}</TabsTrigger>
            <TabsTrigger value="library">{t("subject.pickerFromLibrary")}</TabsTrigger>
          </TabsList>
          <TabsContent value="canvas">
            {renderGrid(canvasSources, t("subject.pickerEmpty"))}
          </TabsContent>
          <TabsContent value="library">
            {source === "library" && (sessionPending || library.isLoading) ? (
              <p className="py-6 text-center text-xs text-muted-foreground">
                {t("library.loading")}
              </p>
            ) : source === "library" && library.isError ? (
              <div className="py-6 text-center text-xs text-muted-foreground">
                <span role="alert">{t("library.loadFailed")}</span>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => void library.refetch()}
                >
                  {t("library.retry")}
                </Button>
              </div>
            ) : (
              renderGrid(libraryRefs, t("subject.pickerEmpty"))
            )}
          </TabsContent>
        </Tabs>
        <div className="flex min-h-0 flex-col gap-3">
          <aside
            className="flex max-h-[25dvh] min-h-0 flex-col gap-2 overflow-y-auto rounded-xl border border-border bg-card/50 p-2.5"
            aria-label={t("subject.refs")}
          >
            <header className="flex items-center justify-between gap-2 text-xs text-muted-foreground">
              <span>{t("subject.refs")}</span>
              <span>{t("subject.refsCount", { count: selected.length })}</span>
            </header>
            {selected.length === 0 ? (
              <p className="my-3 text-center text-xs text-muted-foreground">
                {t("subject.noRefs")}
              </p>
            ) : (
              <ul className="space-y-1.5">
                {selected.map((ref, index) => {
                  const label = refSummary(ref);
                  return (
                    <li
                      key={ref.mediaId}
                      className="flex items-center gap-1 rounded-lg border border-border/70 p-1"
                    >
                      <span
                        className="w-4 shrink-0 text-center text-[11px] text-muted-foreground"
                        aria-hidden="true"
                      >
                        {index + 1}
                      </span>
                      {thumbnail(ref, "size-8 shrink-0 rounded-md object-cover")}
                      <span className="min-w-0 flex-1 truncate text-xs" title={label}>
                        {label}
                      </span>
                      <Button
                        type="button"
                        variant="ghost"
                        size="icon"
                        className="shrink-0 h-6 w-6 rounded-md px-0"
                        aria-label={`${t("subject.moveUp")} ${label}`}
                        disabled={index === 0}
                        onClick={() => moveSelected(index, -1)}
                      >
                        <ArrowUpIcon aria-hidden />
                      </Button>
                      <Button
                        type="button"
                        variant="ghost"
                        size="icon"
                        className="shrink-0 h-6 w-6 rounded-md px-0"
                        aria-label={`${t("subject.moveDown")} ${label}`}
                        disabled={index === selected.length - 1}
                        onClick={() => moveSelected(index, 1)}
                      >
                        <ArrowDownIcon aria-hidden />
                      </Button>
                      <Button
                        type="button"
                        variant="ghost"
                        size="icon"
                        className="shrink-0 h-6 w-6 rounded-md px-0"
                        aria-label={`${t("subject.remove")} ${label}`}
                        onClick={() => removeSelected(ref.mediaId)}
                      >
                        <XIcon aria-hidden />
                      </Button>
                    </li>
                  );
                })}
              </ul>
            )}
          </aside>
        </div>
        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-border pt-3">
          <span
            className="text-xs text-muted-foreground data-[limit]:text-foreground"
            data-limit={atLimit || undefined}
          >
            {t("subject.refsMax", { count: max })}
          </span>
          <div className="flex items-center gap-2">
            <Button type="button" variant="ghost" onClick={() => onOpenChange(false)}>
              {t("subject.cancel")}
            </Button>
            <Button
              type="button"
              onClick={() => {
                onConfirm(selected.map((ref) => ({ ...ref })));
                onOpenChange(false);
              }}
            >
              {t("subject.confirm")}
            </Button>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}
