import { LockOpen, Prohibit } from "@phosphor-icons/react";
import { useMutation } from "@tanstack/react-query";
import { useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import { toast } from "sonner";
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
import { authClient } from "@/lib/auth-client";

export type AdminUserAccessTarget = {
  id: string;
  name: string;
  email: string;
  banned: boolean;
};

type AdminUserAccessDialogProps = {
  target: AdminUserAccessTarget | null;
  onOpenChange: (open: boolean) => void;
  onSuccess: () => void;
};

export function AdminUserAccessDialog({
  target,
  onOpenChange,
  onSuccess,
}: AdminUserAccessDialogProps) {
  const { t } = useTranslation("admin");
  const [reason, setReason] = useState("");

  useEffect(() => {
    if (target) setReason("");
  }, [target]);

  const mutation = useMutation({
    mutationFn: async () => {
      if (!target) return;

      const result = target.banned
        ? await authClient.admin.unbanUser({ userId: target.id })
        : await authClient.admin.banUser({
            userId: target.id,
            banReason: reason.trim() || t("users.access.defaultReason"),
          });
      if (result.error) {
        throw new Error(result.error.message || t("users.access.failed"));
      }
    },
    onSuccess: () => {
      toast.success(target?.banned ? t("users.access.unbanSuccess") : t("users.access.banSuccess"));
      onSuccess();
      onOpenChange(false);
    },
    onError: (error) => {
      toast.error(error instanceof Error ? error.message : t("users.access.failed"));
    },
  });

  const isBanned = target?.banned === true;
  let actionLabel = t("users.access.ban");
  if (isBanned) actionLabel = t("users.access.unban");
  if (mutation.isPending) actionLabel = t("users.access.pending");

  return (
    <Dialog
      open={target !== null}
      onOpenChange={(open) => {
        if (!mutation.isPending) onOpenChange(open);
      }}
    >
      <DialogContent>
        <DialogHeader>
          <DialogTitle>
            {isBanned ? t("users.access.unbanTitle") : t("users.access.banTitle")}
          </DialogTitle>
          <DialogDescription>
            {t("users.access.description", {
              name: target?.name,
              email: target?.email,
            })}
          </DialogDescription>
        </DialogHeader>
        {!isBanned && (
          <div className="space-y-2 py-2">
            <Label htmlFor="admin-ban-reason">{t("users.access.reason")}</Label>
            <Input
              id="admin-ban-reason"
              value={reason}
              onChange={(event) => setReason(event.target.value)}
              placeholder={t("users.access.reasonPlaceholder")}
              autoFocus
            />
            <p className="text-xs text-muted-foreground">{t("users.access.warning")}</p>
          </div>
        )}
        <DialogFooter>
          <Button
            type="button"
            variant="outline"
            disabled={mutation.isPending}
            onClick={() => onOpenChange(false)}
          >
            {t("users.cancel")}
          </Button>
          <Button
            type="button"
            variant={isBanned ? "default" : "destructive"}
            disabled={!target || mutation.isPending}
            onClick={() => mutation.mutate()}
          >
            {isBanned ? (
              <LockOpen className="mr-1 h-4 w-4" />
            ) : (
              <Prohibit className="mr-1 h-4 w-4" />
            )}
            {actionLabel}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
