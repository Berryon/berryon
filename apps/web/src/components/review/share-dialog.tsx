import {
  DotsThree,
  DownloadSimple,
  EnvelopeSimple,
  GlobeHemisphereWest,
  LinkSimple,
  LockSimple,
  Repeat,
  UserMinus,
  UsersThree,
} from "@phosphor-icons/react";
import type { ReviewIdentity, ReviewInvitation } from "@repo/shared";
import { type FormEvent, type ReactNode, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { toast } from "sonner";
import { getSnapshot } from "tldraw";
import { Skeleton } from "@/components/common/berryon-loader";
import { useConfirm } from "@/components/common/dialogs";
import { Avatar, AvatarFallback } from "@/components/ui/avatar";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Input } from "@/components/ui/input";
import { Switch } from "@/components/ui/switch";
import {
  useInviteReviewMember,
  useProjectSharingSettings,
  useRemoveReviewMember,
  useRevokeReviewInvitation,
  useUpdateReviewLink,
} from "@/hooks/use-project-sharing";
import { formatDate } from "@/i18n/format";
import { useSession } from "@/lib/auth-client";
import { getReviewRoute } from "@/lib/routes";
import { useAgentStore } from "@/stores/use-agent-store";

export interface ShareDialogProps {
  projectId: string;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** Hands off to the Explore publish flow; omitted where publishing is unavailable. */
  onPublishToExplore?: () => void;
}

function initials(name: string) {
  return Array.from(name.trim()).slice(0, 2).join("").toUpperCase() || "?";
}

function reviewUrl(projectId: string, token?: string | null) {
  return new URL(getReviewRoute(projectId, token ?? undefined), window.location.origin).toString();
}

export function ShareDialog({
  projectId,
  open,
  onOpenChange,
  onPublishToExplore,
}: ShareDialogProps) {
  const { t, i18n } = useTranslation(["sharing", "common", "canvas"]);
  const language = i18n.resolvedLanguage === "zh-CN" ? "zh-CN" : "en";
  const { data: session } = useSession();
  const editor = useAgentStore((state) => state.editorRef);
  const confirm = useConfirm();
  const linkSectionRef = useRef<HTMLDivElement>(null);
  const [email, setEmail] = useState("");
  const [removeTarget, setRemoveTarget] = useState<ReviewIdentity | null>(null);
  const settings = useProjectSharingSettings(projectId, open);
  const invite = useInviteReviewMember();
  const revoke = useRevokeReviewInvitation();
  const removeMember = useRemoveReviewMember();
  const updateLink = useUpdateReviewLink();

  const owner = session?.user;
  const members = (settings.data?.members ?? []).filter((member) => member.id !== owner?.id);
  const linkEnabled = settings.data?.linkEnabled ?? false;

  const handleOpenChange = (nextOpen: boolean) => {
    if (!nextOpen) {
      setEmail("");
      setRemoveTarget(null);
    }
    onOpenChange(nextOpen);
  };

  const handleInvite = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const invitedEmail = email.trim();
    if (!invitedEmail) return;
    try {
      const result = await invite.mutateAsync({ projectId, email: invitedEmail });
      setEmail("");
      if (result.invitation.status === "failed") {
        toast.error(t("sharing:dialog.failed"));
      } else {
        toast.success(t("sharing:dialog.invitedSuccess", { email: invitedEmail }));
      }
    } catch {
      // The shared API client presents the server error.
    }
  };

  const handleResend = async (invitation: ReviewInvitation) => {
    try {
      const result = await invite.mutateAsync({ projectId, email: invitation.email });
      if (result.invitation.status === "failed") {
        toast.error(t("sharing:dialog.failed"));
      } else {
        toast.success(t("sharing:dialog.resentSuccess"));
      }
    } catch {
      // The shared API client presents the server error.
    }
  };

  const handleRevoke = async (invitationId: string) => {
    try {
      await revoke.mutateAsync({ projectId, invitationId });
      toast.success(t("sharing:dialog.revokedSuccess"));
    } catch {
      // The shared API client presents the server error.
    }
  };

  const handleRemove = async () => {
    if (!removeTarget) return;
    try {
      await removeMember.mutateAsync({ projectId, userId: removeTarget.id });
      setRemoveTarget(null);
      toast.success(t("sharing:dialog.removedSuccess"));
    } catch {
      // The shared API client presents the server error.
    }
  };

  const handleLinkToggle = async (nextEnabled: boolean) => {
    const accepted = await confirm({
      title: t(nextEnabled ? "sharing:dialog.enableLinkTitle" : "sharing:dialog.disableLinkTitle"),
      description: t(
        nextEnabled
          ? "sharing:dialog.enableLinkDescription"
          : "sharing:dialog.disableLinkDescription",
      ),
    });
    if (!accepted) return;
    try {
      await updateLink.mutateAsync({ projectId, action: nextEnabled ? "enable" : "disable" });
      toast.success(t(nextEnabled ? "sharing:dialog.linkEnabled" : "sharing:dialog.linkDisabled"));
    } catch {
      // The shared API client presents the server error.
    }
  };

  const handleResetLink = async () => {
    const accepted = await confirm({
      title: t("sharing:dialog.resetLinkTitle"),
      description: t("sharing:dialog.resetLinkDescription"),
    });
    if (!accepted) return;
    try {
      await updateLink.mutateAsync({ projectId, action: "reset" });
      toast.success(t("sharing:dialog.linkReset"));
    } catch {
      // The shared API client presents the server error.
    }
  };

  const handleCopyLink = async () => {
    const token = linkEnabled ? settings.data?.token : null;
    try {
      await navigator.clipboard.writeText(reviewUrl(projectId, token));
      toast.success(t("sharing:dialog.copied"));
    } catch {
      toast.error(t("sharing:dialog.copyFailed"));
    }
  };

  const handleExportCanvasJson = () => {
    if (!editor) {
      toast.info(t("canvas:shortcutsMenus.exportCanvasJsonUnavailable"));
      return;
    }
    try {
      const snapshot = getSnapshot(editor.store);
      const blob = new Blob([JSON.stringify(snapshot, null, 2)], { type: "application/json" });
      const url = URL.createObjectURL(blob);
      const anchor = document.createElement("a");
      anchor.href = url;
      anchor.download = `${projectId}.berryon.json`;
      document.body.appendChild(anchor);
      anchor.click();
      anchor.remove();
      URL.revokeObjectURL(url);
      toast.success(t("canvas:shortcutsMenus.exportCanvasJsonSuccess"));
    } catch {
      toast.error(t("canvas:shortcutsMenus.exportCanvasJsonFailed"));
    }
  };

  return (
    <Dialog open={open} onOpenChange={handleOpenChange}>
      <DialogContent
        style={{ zIndex: 600 }}
        className="max-h-[min(760px,calc(100dvh-2rem))] w-[calc(100%-1.5rem)] max-w-xl gap-0 overflow-y-auto p-0 sm:w-full"
      >
        <DialogHeader className="px-5 pb-4 pt-5 pr-12 sm:px-6 sm:pt-6 sm:pr-12">
          <DialogTitle className="text-xl">{t("sharing:dialog.title")}</DialogTitle>
          <DialogDescription>{t("sharing:dialog.description")}</DialogDescription>
        </DialogHeader>

        <div className="space-y-5 px-5 pb-5 sm:px-6 sm:pb-6">
          <div
            ref={linkSectionRef}
            tabIndex={-1}
            className="rounded-xl border border-border/80 bg-muted/25 p-4 outline-none"
          >
            <div className="flex items-start justify-between gap-4">
              <div className="flex min-w-0 gap-3">
                <div className="mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-muted">
                  {linkEnabled ? (
                    <UsersThree className="h-4 w-4 text-muted-foreground" />
                  ) : (
                    <LockSimple className="h-4 w-4 text-muted-foreground" />
                  )}
                </div>
                <div>
                  <h3 className="text-sm font-medium">{t("sharing:dialog.linkAccess")}</h3>
                  <p className="mt-0.5 text-sm">
                    {t(linkEnabled ? "sharing:dialog.public" : "sharing:dialog.restricted")}
                  </p>
                </div>
              </div>
              <Switch
                checked={linkEnabled}
                disabled={settings.isLoading || settings.isError || updateLink.isPending}
                onCheckedChange={handleLinkToggle}
                aria-label={t("sharing:dialog.linkAccess")}
              />
            </div>

            <div className="mt-3 rounded-lg bg-muted/45 px-3 py-2.5 text-xs text-muted-foreground">
              <p>
                {t(linkEnabled ? "sharing:dialog.publicHelp" : "sharing:dialog.restrictedHelp")}
              </p>
              <p className="mt-1">
                {t(linkEnabled ? "sharing:dialog.publicWarning" : "sharing:dialog.reopenHelp")}
              </p>
            </div>

            <div className="mt-4 flex flex-col-reverse gap-2 sm:flex-row sm:items-center sm:justify-between">
              {linkEnabled ? (
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  disabled={updateLink.isPending}
                  onClick={handleResetLink}
                >
                  <Repeat className="h-4 w-4" />
                  {t("sharing:dialog.resetLink")}
                </Button>
              ) : (
                <span />
              )}
              <Button
                type="button"
                disabled={
                  settings.isLoading || settings.isError || (linkEnabled && !settings.data?.token)
                }
                onClick={handleCopyLink}
              >
                <LinkSimple className="h-4 w-4" />
                {t("sharing:dialog.copyLink")}
              </Button>
            </div>
          </div>

          <form
            className="flex flex-col gap-2 border-t border-border pt-5 sm:flex-row"
            onSubmit={handleInvite}
          >
            <div className="relative min-w-0 flex-1">
              <EnvelopeSimple className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
              <Input
                type="email"
                required
                autoComplete="email"
                value={email}
                onChange={(event) => setEmail(event.target.value)}
                className="bg-background pl-9"
                placeholder={t("sharing:dialog.invitePlaceholder")}
              />
            </div>
            <Button type="submit" disabled={invite.isPending || !email.trim()}>
              {t("sharing:dialog.invite")}
            </Button>
          </form>

          <section aria-labelledby="share-people-heading">
            <h3 id="share-people-heading" className="mb-2 text-sm font-medium">
              {t("sharing:dialog.invited")}
            </h3>

            {settings.isLoading ? (
              <Skeleton className="h-28 rounded-xl" aria-hidden="false" aria-busy="true" />
            ) : settings.isError ? (
              <div className="rounded-xl border border-border bg-muted/30 p-4 text-sm">
                <p className="text-muted-foreground">{t("sharing:dialog.loadError")}</p>
                <Button
                  className="mt-3"
                  size="sm"
                  variant="outline"
                  onClick={() => settings.refetch()}
                >
                  {t("sharing:dialog.retryLoad")}
                </Button>
              </div>
            ) : (
              <div className="divide-y divide-border/70 rounded-xl border border-border/80">
                {owner ? (
                  <PersonRow
                    identity={{ id: owner.id, name: owner.name, image: owner.image ?? null }}
                    detail={t("sharing:dialog.owner")}
                    suffix={t("sharing:dialog.you")}
                  />
                ) : null}
                {members.map((member) => (
                  <PersonRow
                    key={member.id}
                    identity={member}
                    detail={t("sharing:dialog.memberAccess")}
                    actions={
                      <DropdownMenu modal={false}>
                        <DropdownMenuTrigger asChild>
                          <Button
                            type="button"
                            variant="ghost"
                            size="icon"
                            className="h-8 w-8"
                            aria-label={t("sharing:dialog.moreActions", { name: member.name })}
                          >
                            <DotsThree className="h-4 w-4" />
                          </Button>
                        </DropdownMenuTrigger>
                        <DropdownMenuContent align="end">
                          <DropdownMenuItem
                            className="text-destructive focus:text-destructive"
                            onSelect={() => setRemoveTarget(member)}
                          >
                            <UserMinus className="mr-2 h-4 w-4" />
                            {t("sharing:dialog.removeMember")}
                          </DropdownMenuItem>
                        </DropdownMenuContent>
                      </DropdownMenu>
                    }
                  />
                ))}
                {(settings.data?.invitations ?? []).map((invitation) => (
                  <InvitationRow
                    key={invitation.id}
                    invitation={invitation}
                    language={language}
                    pending={invite.isPending || revoke.isPending}
                    onResend={() => handleResend(invitation)}
                    onRevoke={() => handleRevoke(invitation.id)}
                  />
                ))}
              </div>
            )}

            {removeTarget ? (
              <div className="mt-3 rounded-xl border border-destructive/35 bg-destructive/8 p-3">
                <p className="text-sm font-medium">
                  {t("sharing:dialog.removeTitle", { name: removeTarget.name })}
                </p>
                <p className="mt-1 text-xs text-muted-foreground">
                  {t(
                    linkEnabled
                      ? "sharing:dialog.removePublicDescription"
                      : "sharing:dialog.removeDescription",
                  )}
                </p>
                <div className="mt-3 flex flex-wrap justify-end gap-2">
                  {linkEnabled ? (
                    <Button
                      type="button"
                      size="sm"
                      variant="ghost"
                      onClick={() => {
                        linkSectionRef.current?.scrollIntoView({
                          behavior: "smooth",
                          block: "center",
                        });
                        linkSectionRef.current?.focus();
                      }}
                    >
                      {t("sharing:dialog.manageLink")}
                    </Button>
                  ) : null}
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    onClick={() => setRemoveTarget(null)}
                  >
                    {t("common:cancel")}
                  </Button>
                  <Button
                    type="button"
                    size="sm"
                    variant="destructive"
                    disabled={removeMember.isPending}
                    onClick={handleRemove}
                  >
                    {t("sharing:dialog.removeMember")}
                  </Button>
                </div>
              </div>
            ) : null}
          </section>

          <div className="flex items-center justify-between gap-4 border-t border-border pt-5">
            <div className="flex min-w-0 gap-3">
              <div className="mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-muted">
                <DownloadSimple className="h-4 w-4 text-muted-foreground" />
              </div>
              <div className="min-w-0">
                <h3 className="text-sm font-medium">
                  {t("canvas:shortcutsMenus.exportCanvasJson")}
                </h3>
                <p className="mt-0.5 text-xs text-muted-foreground">
                  {t("canvas:shortcutsMenus.exportCanvasJsonDescription")}
                </p>
              </div>
            </div>
            <Button
              type="button"
              variant="outline"
              className="shrink-0"
              disabled={!editor}
              onClick={handleExportCanvasJson}
            >
              <DownloadSimple className="h-4 w-4" />
              .berryon.json
            </Button>
          </div>

          {onPublishToExplore ? (
            <div className="flex items-center justify-between gap-4 border-t border-border pt-5">
              <div className="flex min-w-0 gap-3">
                <div className="mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-muted">
                  <GlobeHemisphereWest className="h-4 w-4 text-muted-foreground" />
                </div>
                <div className="min-w-0">
                  <h3 className="text-sm font-medium">{t("sharing:dialog.publishTitle")}</h3>
                  <p className="mt-0.5 text-xs text-muted-foreground">
                    {t("sharing:dialog.publishDescription")}
                  </p>
                </div>
              </div>
              <Button
                type="button"
                variant="outline"
                className="shrink-0"
                onClick={() => {
                  handleOpenChange(false);
                  onPublishToExplore();
                }}
              >
                {t("sharing:dialog.publishAction")}
              </Button>
            </div>
          ) : null}
        </div>
      </DialogContent>
    </Dialog>
  );
}

function PersonRow({
  identity,
  detail,
  suffix,
  actions,
}: {
  identity: ReviewIdentity;
  detail: string;
  suffix?: string;
  actions?: ReactNode;
}) {
  return (
    <div className="flex min-h-14 items-center gap-3 px-3 py-2.5">
      <Avatar className="h-8 w-8 border border-border">
        <AvatarFallback className="text-xs">{initials(identity.name)}</AvatarFallback>
      </Avatar>
      <div className="min-w-0 flex-1">
        <p className="truncate text-sm font-medium">
          {identity.name}
          {suffix ? (
            <span className="ml-1 font-normal text-muted-foreground">({suffix})</span>
          ) : null}
        </p>
        <p className="truncate text-xs text-muted-foreground">{detail}</p>
      </div>
      {actions}
    </div>
  );
}

function InvitationRow({
  invitation,
  language,
  pending,
  onResend,
  onRevoke,
}: {
  invitation: ReviewInvitation;
  language: "en" | "zh-CN";
  pending: boolean;
  onResend: () => void;
  onRevoke: () => void;
}) {
  const { t } = useTranslation("sharing");
  const statusKeys = { failed: "failed", pending: "pending", sent: "sent" } as const;
  const statusKey = statusKeys[invitation.status];
  return (
    <div className="flex min-h-14 items-center gap-3 px-3 py-2.5">
      <Avatar className="h-8 w-8 border border-border border-dashed">
        <AvatarFallback>
          <EnvelopeSimple className="h-3.5 w-3.5 text-muted-foreground" />
        </AvatarFallback>
      </Avatar>
      <div className="min-w-0 flex-1">
        <p className="truncate text-sm font-medium">{invitation.email}</p>
        <p
          className={
            invitation.status === "failed"
              ? "text-xs text-destructive"
              : "text-xs text-muted-foreground"
          }
        >
          {t(`dialog.${statusKey}`)} ·{" "}
          {t("dialog.expires", { date: formatDate(invitation.expiresAt, language) })}
        </p>
      </div>
      <DropdownMenu modal={false}>
        <DropdownMenuTrigger asChild>
          <Button
            type="button"
            variant="ghost"
            size="icon"
            className="h-8 w-8"
            aria-label={t("dialog.moreActions", { name: invitation.email })}
          >
            <DotsThree className="h-4 w-4" />
          </Button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end">
          <DropdownMenuItem disabled={pending} onSelect={onResend}>
            <Repeat className="mr-2 h-4 w-4" />
            {t(invitation.status === "failed" ? "dialog.retry" : "dialog.resend")}
          </DropdownMenuItem>
          <DropdownMenuSeparator />
          <DropdownMenuItem
            disabled={pending}
            className="text-destructive focus:text-destructive"
            onSelect={onRevoke}
          >
            {t("dialog.cancelInvitation")}
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>
    </div>
  );
}
