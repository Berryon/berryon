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
import {
  formatShowcaseNodeCountLine,
  formatShowcaseRuntime,
  showcaseAspectRatioToCss,
  showcaseAspectRatioValue,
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
  const clone = useCloneFlowShowcase();
  const update = useUpdateFlowShowcase();
  const remove = useDeleteFlowShowcase();
  const [confirm, setConfirm] = useState<AdminAction | null>(null);
  // The confirm copy must survive its own exit animation after the action resets state.
  const [confirmShown, setConfirmShown] = useState<AdminAction | null>(null);
  if (confirm && confirm !== confirmShown) setConfirmShown(confirm);
  // Radix unmounts the content on close; keep the last showcase so it does not blank mid-animation.
  const [shown, setShown] = useState(showcase);
  if (showcase && showcase !== shown) setShown(showcase);
  const current = showcase ?? shown;
  const copy = current ? resolveFlowShowcaseCopy(current.copy, locale) : null;
  const busy = clone.isPending || update.isPending || remove.isPending;

  const countLine = current
    ? formatShowcaseNodeCountLine(current.nodeTypeCounts, ({ type, count }) =>
        t(`showcase.counts.${type}`, { count }),
      )
    : "";

  const use = async () => {
    if (!current) return;
    try {
      const { projectId } = await clone.mutateAsync(current.id);
      navigate(getNodeFlowRoute(projectId));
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
        <DialogContent
          closeLabel={t("showcase.detail.close")}
          className="max-h-[calc(100dvh-2rem)] w-[calc(100%-2rem)] max-w-[1080px] gap-0 overflow-y-auto p-5 sm:p-8"
          onCloseAutoFocus={onCloseAutoFocus}
        >
          {current && copy && (
            <>
              <div className="mb-5 pr-8">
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
                <DialogTitle className="text-2xl font-semibold tracking-tight">
                  {copy.title}
                </DialogTitle>
                <DialogDescription className="mt-2 max-w-3xl leading-relaxed">
                  {copy.logline}
                </DialogDescription>
              </div>
              <div
                className="mx-auto w-full overflow-hidden rounded-xl bg-black"
                style={{
                  aspectRatio: showcaseAspectRatioToCss(aspect),
                  width: `min(100%, calc(62dvh * ${showcaseAspectRatioValue(aspect)}))`,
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
              {copy.learnPoints.length > 0 && (
                <section className="mt-6" aria-labelledby="flow-showcase-learn">
                  <h3 id="flow-showcase-learn" className="text-sm font-semibold text-foreground">
                    {t("showcase.detail.learnTitle")}
                  </h3>
                  <ul className="mt-3 grid gap-x-8 gap-y-2.5 sm:grid-cols-2">
                    {copy.learnPoints.map((point) => (
                      <li key={point} className="flex gap-2.5 text-sm leading-5 text-foreground/90">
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
              <div className="sticky -bottom-5 mt-6 flex flex-col gap-3 border-t border-border bg-dialog py-4 sm:static sm:mt-7 sm:flex-row sm:items-center sm:justify-between sm:gap-4 sm:pt-6 sm:pb-0">
                <p className="min-w-0 text-xs leading-relaxed text-muted-foreground">
                  {countLine && t("showcase.detail.builtWith", { nodes: countLine })}
                </p>
                <div className="flex shrink-0 flex-wrap items-center gap-2">
                  {isAdmin && (
                    <>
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
                    </>
                  )}
                  <Button
                    type="button"
                    className="gap-2 rounded-lg"
                    disabled={busy}
                    onClick={() => void use()}
                  >
                    {clone.isPending ? t("showcase.detail.using") : t("showcase.detail.use")}
                    {!clone.isPending && <ArrowRightIcon aria-hidden="true" className="size-4" />}
                  </Button>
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
