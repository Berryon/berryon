import { ArrowRightIcon, CheckCircleIcon } from "@phosphor-icons/react";
import { type FlowShowcaseSummary, resolveFlowShowcaseCopy } from "@repo/shared";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { useNavigate } from "react-router";
import { toast } from "sonner";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { badgeVariants } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog";
import {
  useCloneFlowShowcase,
  useDeleteFlowShowcase,
  useUpdateFlowShowcase,
} from "@/hooks/use-flow-showcases";
import { useUpdateProject } from "@/hooks/use-projects";
import { getCurrentUserId, useSession } from "@/lib/auth-client";
import {
  formatShowcaseNodeCountLine,
  formatShowcaseRuntime,
  showcaseAspectRatioToCss,
  showcaseAspectRatioValue,
  showcaseCopyName,
} from "@/lib/flow-showcase";
import { getNodeFlowRoute } from "@/lib/routes";

type AdminAction = { kind: "delete" } | { kind: "visibility"; toPublic: boolean };

interface FlowShowcaseDetailDialogProps {
  showcase: FlowShowcaseSummary | null;
  locale: string;
  isAdmin: boolean;
  onClose: () => void;
  /** Restores focus to the card that opened the dialog. */
  onCloseAutoFocus?: (event: Event) => void;
}

/** Watch the film with sound, read what it teaches, then clone the canvas. */
export function FlowShowcaseDetailDialog({
  showcase,
  locale,
  isAdmin,
  onClose,
  onCloseAutoFocus,
}: FlowShowcaseDetailDialogProps) {
  const { t } = useTranslation("nodeFlow");
  const navigate = useNavigate();
  const { data: session } = useSession();
  const ownerId = session?.user.id;
  const clone = useCloneFlowShowcase();
  const update = useUpdateFlowShowcase();
  const remove = useDeleteFlowShowcase();
  const rename = useUpdateProject({ quiet: true });
  const [confirm, setConfirm] = useState<AdminAction | null>(null);
  // The confirm copy must survive its own exit animation after the action resets state.
  const [confirmShown, setConfirmShown] = useState<AdminAction | null>(null);
  if (confirm && confirm !== confirmShown) setConfirmShown(confirm);
  // Radix unmounts the content on close; keep the last showcase so it does not blank mid-animation.
  const [shown, setShown] = useState(showcase);
  if (showcase && showcase !== shown) setShown(showcase);
  const current = showcase ?? shown;
  const copy = current ? resolveFlowShowcaseCopy(current.copy, locale) : null;
  const copying = clone.isPending || rename.isPending;
  const busy = copying || update.isPending || remove.isPending;

  const countLine = current
    ? formatShowcaseNodeCountLine(current.nodeTypeCounts, ({ type, count }) =>
        t(`showcase.counts.${type}`, { count }),
      )
    : "";

  const use = async () => {
    if (!current || !ownerId) return;
    try {
      const { projectId } = await clone.mutateAsync(current.id);
      if (getCurrentUserId() !== ownerId) return;
      // The server names the copy after the English title; give it the title the user just read
      // plus a "(copy)" mark so it never looks like the original in lists and the switcher.
      if (copy) {
        const name = showcaseCopyName(copy.title, (title) =>
          t("showcase.detail.copyName", { title }),
        );
        try {
          await rename.mutateAsync({ id: projectId, data: { name } });
        } catch {
          // The project already exists. Do not invite the user to clone it a second time.
          toast.warning(t("showcase.detail.copyNameFailed"));
        }
      }
      if (getCurrentUserId() === ownerId) navigate(getNodeFlowRoute(projectId));
    } catch {
      toast.error(t("showcase.detail.useFailed"));
    }
  };

  const toggleVisibility = async () => {
    if (!current) return;
    try {
      await update.mutateAsync({
        id: current.id,
        visibility:
          confirmShown?.kind === "visibility" && confirmShown.toPublic ? "public" : "admin",
      });
      toast.success(t("showcase.detail.visibilityUpdated"));
    } catch {
      toast.error(t("showcase.detail.updateFailed"));
    }
  };

  const deleteShowcase = async () => {
    if (!current) return;
    try {
      await remove.mutateAsync(current.id);
      toast.success(t("showcase.detail.deleted"));
      onClose();
    } catch {
      toast.error(t("showcase.detail.deleteFailed"));
    }
  };

  const aspect = current?.aspectRatio ?? "16:9";

  return (
    <>
      <Dialog open={showcase !== null} onOpenChange={(open) => !open && !busy && onClose()}>
        {/*
          Below `lg` the dialog is one column that scrolls as a whole with the actions pinned to its
          bottom edge. From `lg` it is two panes: the film on the left, and on the right the text
          (which scrolls on short screens) above the pinned actions. The text pane is
          `display: contents` below `lg` so the header can sit above the film there.
        */}
        <DialogContent
          closeLabel={t("showcase.detail.close")}
          className="flex max-h-[calc(100dvh-2rem)] w-[calc(100%-2rem)] max-w-[1200px] flex-col gap-0 overflow-y-auto p-0 lg:flex-row lg:overflow-hidden"
          onCloseAutoFocus={onCloseAutoFocus}
        >
          {current && copy && (
            <>
              <div className="order-2 shrink-0 px-5 pb-5 lg:order-1 lg:flex lg:min-w-0 lg:flex-1 lg:items-center lg:justify-center lg:p-8">
                <div
                  className="mx-auto w-full overflow-hidden rounded-xl bg-black [--video-height:45dvh] lg:[--video-height:calc(100dvh-8rem)]"
                  style={{
                    aspectRatio: showcaseAspectRatioToCss(aspect),
                    width: `min(100%, calc(var(--video-height) * ${showcaseAspectRatioValue(aspect)}))`,
                  }}
                >
                  {/* biome-ignore lint/a11y/useMediaCaption: Generated films have no caption track. */}
                  <video
                    key={current.id}
                    src={current.filmUrl}
                    poster={current.coverUrl}
                    controls
                    playsInline
                    preload="metadata"
                    className="h-full w-full object-contain"
                  />
                </div>
              </div>
              <div className="contents lg:order-2 lg:flex lg:min-h-0 lg:w-[23rem] lg:shrink-0 lg:flex-col lg:border-l lg:border-border">
                <div className="order-1 shrink-0 px-5 pt-5 pr-12 pb-4 sm:pt-6 lg:px-7 lg:pt-8 lg:pb-0">
                  <div className="mb-3 flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
                    <span className={badgeVariants({ variant: "outline" })}>{copy.style}</span>
                    <span className="tabular-nums">
                      {t("showcase.detail.runtime")} {formatShowcaseRuntime(current.runtimeSeconds)}
                    </span>
                    {current.visibility === "admin" && (
                      <span className={badgeVariants({ variant: "secondary" })}>
                        {t("showcase.adminOnly")}
                      </span>
                    )}
                  </div>
                  <DialogTitle className="text-2xl leading-tight font-semibold tracking-tight">
                    {copy.title}
                  </DialogTitle>
                  <DialogDescription className="mt-2 max-w-3xl leading-relaxed">
                    {copy.logline}
                  </DialogDescription>
                </div>
                <div className="order-3 shrink-0 px-5 pb-5 lg:min-h-0 lg:flex-1 lg:shrink lg:overflow-y-auto lg:px-7 lg:pt-6">
                  {copy.learnPoints.length > 0 && (
                    <section aria-labelledby="flow-showcase-learn">
                      <h3
                        id="flow-showcase-learn"
                        className="text-sm font-semibold text-foreground"
                      >
                        {t("showcase.detail.learnTitle")}
                      </h3>
                      <ul className="mt-3 grid gap-x-8 gap-y-2.5 sm:grid-cols-2 lg:grid-cols-1">
                        {copy.learnPoints.map((point) => (
                          <li
                            key={point}
                            className="flex gap-2.5 text-sm leading-5 text-foreground/90"
                          >
                            <CheckCircleIcon
                              aria-hidden="true"
                              weight="fill"
                              className="mt-0.5 size-4 shrink-0 text-primary"
                            />
                            <span>{point}</span>
                          </li>
                        ))}
                      </ul>
                    </section>
                  )}
                  {countLine && (
                    <p className="mt-5 text-xs leading-relaxed text-muted-foreground">
                      {t("showcase.detail.builtWith", { nodes: countLine })}
                    </p>
                  )}
                </div>
                <div className="sticky bottom-0 order-4 flex shrink-0 flex-col gap-2 border-t border-border bg-dialog px-5 py-4 sm:flex-row-reverse sm:items-center sm:justify-between lg:flex-col lg:items-stretch lg:px-7 lg:py-5">
                  <Button
                    type="button"
                    className="w-full gap-2 rounded-lg sm:w-auto lg:w-full"
                    disabled={busy}
                    onClick={() => void use()}
                  >
                    {copying ? t("showcase.detail.using") : t("showcase.detail.use")}
                    {!copying && <ArrowRightIcon aria-hidden="true" className="size-4" />}
                  </Button>
                  {isAdmin && (
                    <div className="flex items-center gap-2 *:flex-1 sm:*:flex-none lg:*:flex-1">
                      <Button
                        type="button"
                        variant="ghost"
                        className="text-destructive hover:text-destructive"
                        disabled={busy}
                        onClick={() => setConfirm({ kind: "delete" })}
                      >
                        {t("showcase.detail.deleteAction")}
                      </Button>
                      <Button
                        type="button"
                        variant="outline"
                        disabled={busy}
                        onClick={() =>
                          setConfirm({
                            kind: "visibility",
                            toPublic: current.visibility === "admin",
                          })
                        }
                      >
                        {current.visibility === "admin"
                          ? t("showcase.detail.makePublic")
                          : t("showcase.detail.makeAdminOnly")}
                      </Button>
                    </div>
                  )}
                </div>
              </div>
            </>
          )}
        </DialogContent>
      </Dialog>
      <AlertDialog open={confirm !== null} onOpenChange={(open) => !open && setConfirm(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>
              {confirmShown?.kind === "delete"
                ? t("showcase.detail.deleteConfirmTitle")
                : confirmShown?.kind === "visibility" && confirmShown.toPublic
                  ? t("showcase.detail.publicConfirmTitle")
                  : t("showcase.detail.adminConfirmTitle")}
            </AlertDialogTitle>
            <AlertDialogDescription>
              {confirmShown?.kind === "delete"
                ? t("showcase.detail.deleteConfirmBody", { title: copy?.title })
                : confirmShown?.kind === "visibility" && confirmShown.toPublic
                  ? t("showcase.detail.publicConfirmBody", { title: copy?.title })
                  : t("showcase.detail.adminConfirmBody", { title: copy?.title })}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>{t("showcase.detail.cancel")}</AlertDialogCancel>
            <AlertDialogAction
              className={
                confirmShown?.kind === "delete"
                  ? "bg-destructive text-destructive-foreground hover:bg-destructive/90"
                  : undefined
              }
              onClick={() =>
                void (confirmShown?.kind === "delete" ? deleteShowcase() : toggleVisibility())
              }
            >
              {confirmShown?.kind === "delete"
                ? t("showcase.detail.deleteConfirmAction")
                : confirmShown?.kind === "visibility" && confirmShown.toPublic
                  ? t("showcase.detail.publicConfirmAction")
                  : t("showcase.detail.adminConfirmAction")}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  );
}
