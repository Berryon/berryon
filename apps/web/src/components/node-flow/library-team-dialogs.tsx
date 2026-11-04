import type { TeamMemberSummary, TeamRole } from "@repo/shared";
import { useTranslation } from "react-i18next";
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

function roleLabel(t: (key: string) => string, role: TeamRole) {
  if (role === "owner") return t("library.teamOwner");
  if (role === "editor") return t("library.teamEditor");
  return t("library.teamViewer");
}

export function TeamCreateDialog({
  open,
  onOpenChange,
  name,
  onNameChange,
  error,
  onCreate,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  name: string;
  onNameChange: (name: string) => void;
  error: boolean;
  onCreate: () => void;
}) {
  const { t } = useTranslation("nodeFlow");
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="nf-library-team-dialog">
        <DialogHeader>
          <DialogTitle>{t("library.teamNew")}</DialogTitle>
          <DialogDescription>{t("library.teamEmpty")}</DialogDescription>
        </DialogHeader>
        <Input
          value={name}
          maxLength={60}
          aria-label={t("library.teamName")}
          placeholder={t("library.teamName")}
          onChange={(event) => onNameChange(event.target.value)}
        />
        {error && (
          <p className="nf-library-error" role="alert">
            {t("library.teamCreateFailed")}
          </p>
        )}
        <DialogFooter>
          <Button type="button" variant="ghost" onClick={() => onOpenChange(false)}>
            {t("library.cancel")}
          </Button>
          <Button type="button" disabled={!name.trim()} onClick={onCreate}>
            {t("library.teamCreate")}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

export function TeamMembersDialog({
  open,
  onOpenChange,
  teamName,
  isOwner,
  members,
  loading,
  error,
  onRetry,
  inviteEmail,
  onInviteEmailChange,
  inviteRole,
  onInviteRoleChange,
  inviteError,
  onInvite,
  onRemove,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  teamName: string;
  isOwner: boolean;
  members: readonly TeamMemberSummary[];
  loading: boolean;
  error: boolean;
  onRetry: () => void;
  inviteEmail: string;
  onInviteEmailChange: (email: string) => void;
  inviteRole: "editor" | "viewer";
  onInviteRoleChange: (role: "editor" | "viewer") => void;
  inviteError: boolean;
  onInvite: () => void;
  onRemove: (userId: string) => void;
}) {
  const { t } = useTranslation("nodeFlow");
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="nf-library-team-dialog">
        <DialogHeader>
          <DialogTitle>{t("library.teamMembersTitle", { name: teamName })}</DialogTitle>
          <DialogDescription>
            {isOwner ? t("library.teamInvite") : t("library.teamMembersOnlyOwner")}
          </DialogDescription>
        </DialogHeader>
        {loading && (
          <p className="nf-library-status" role="status">
            {t("library.loading")}
          </p>
        )}
        {error && (
          <div className="nf-library-status">
            <span role="alert">{t("library.teamMemberListFailed")}</span>
            <Button type="button" variant="ghost" size="sm" onClick={onRetry}>
              {t("library.retry")}
            </Button>
          </div>
        )}
        <ul className="nf-library-team-members">
          {members.map((member) => (
            <li key={member.userId}>
              <span>{member.name}</span>
              <span className="nf-library-team-member-email">{member.email}</span>
              <span className="nf-library-team-role">{roleLabel(t, member.role as TeamRole)}</span>
              {isOwner && member.role !== "owner" && (
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  onClick={() => onRemove(member.userId)}
                >
                  {t("library.teamRemoveMember")}
                </Button>
              )}
            </li>
          ))}
        </ul>
        {isOwner && (
          <form
            className="nf-library-team-invite"
            onSubmit={(event) => {
              event.preventDefault();
              onInvite();
            }}
          >
            <Input
              type="email"
              value={inviteEmail}
              maxLength={320}
              aria-label={t("library.teamInviteEmail")}
              placeholder={t("library.teamInviteEmail")}
              onChange={(event) => onInviteEmailChange(event.target.value)}
            />
            <select
              aria-label={t("library.teamInviteRole")}
              value={inviteRole}
              onChange={(event) =>
                onInviteRoleChange(event.target.value === "editor" ? "editor" : "viewer")
              }
            >
              <option value="viewer">{t("library.teamViewer")}</option>
              <option value="editor">{t("library.teamEditor")}</option>
            </select>
            <Button type="submit" size="sm" disabled={!inviteEmail.trim()}>
              {t("library.teamInviteSubmit")}
            </Button>
          </form>
        )}
        {inviteError && (
          <p className="nf-library-error" role="alert">
            {t("library.teamInviteFailed")}
          </p>
        )}
      </DialogContent>
    </Dialog>
  );
}
