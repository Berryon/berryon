import { useState } from "react";
import { useTranslation } from "react-i18next";
import { toast } from "sonner";
import { BerryonLoader } from "@/components/common/berryon-loader";
import { Avatar, AvatarFallback } from "@/components/ui/avatar";
import { Button } from "@/components/ui/button";
import {
  type DesktopAccountBridge,
  type DesktopAccountState,
  getAccountInitials,
  reopenSignIn,
  runDesktopAccount,
} from "@/lib/desktop-account";

export function BerryonAccountCard({ account }: { account: DesktopAccountState }) {
  const { t } = useTranslation(["settings", "common"]);
  const [busy, setBusy] = useState(false);
  const run = async (action: (bridge: DesktopAccountBridge) => Promise<void>) => {
    setBusy(true);
    const done = await runDesktopAccount(action);
    setBusy(false);
    if (!done) toast.error(t("common:aiSteps.failed"));
  };
  const { status, user, error } = account;

  if (status === "signed_in" && user) {
    const name = user.name?.trim();
    return (
      <div data-berryon-account={status} className="rounded-xl border border-border bg-card p-4">
        <div className="flex items-center gap-3">
          <Avatar className="size-10">
            <AvatarFallback className="bg-[#ffcca0] text-sm font-semibold text-[#392a20]">
              {getAccountInitials(user)}
            </AvatarFallback>
          </Avatar>
          <div className="min-w-0 flex-1">
            <p className="truncate text-sm font-medium" title={name || user.email}>
              {name || user.email}
            </p>
            {name ? (
              <p className="truncate text-xs text-muted-foreground" title={user.email}>
                {user.email}
              </p>
            ) : null}
          </div>
          <Button
            variant="outline"
            size="sm"
            disabled={busy}
            onClick={() => void run((bridge) => bridge.signOut())}
          >
            {t("berryonAccount.signOut")}
          </Button>
        </div>
        <p className="mt-3 border-t border-border pt-3 text-xs text-muted-foreground">
          {t("berryonAccount.signOutHint")}
        </p>
      </div>
    );
  }

  const waiting = status === "connecting";
  const verify = status === "verification_required";
  let body = t("berryonAccount.signedOut");
  if (waiting) body = t("berryonAccount.waiting");
  else if (verify) body = t("berryonAccount.verify");
  return (
    <div data-berryon-account={status} className="rounded-xl border border-border bg-card p-4">
      <div className="flex min-h-9 flex-wrap items-center gap-3">
        <p className="min-w-0 flex-1 basis-56 text-sm text-muted-foreground">{body}</p>
        {waiting ? (
          <>
            <BerryonLoader size="inline" />
            <Button
              variant="ghost"
              size="sm"
              onClick={() => void runDesktopAccount((bridge) => bridge.cancelSignIn())}
            >
              {t("common:desktopAccount.waiting.cancel")}
            </Button>
          </>
        ) : null}
        {verify ? (
          <Button size="sm" disabled={busy} onClick={() => void run((bridge) => bridge.refresh())}>
            {t("common:desktopAccount.verify.action")}
          </Button>
        ) : (
          <Button
            size="sm"
            variant={waiting ? "outline" : "default"}
            disabled={status === "loading"}
            onClick={() =>
              void runDesktopAccount(waiting ? reopenSignIn : (bridge) => bridge.signIn())
            }
          >
            {waiting
              ? t("common:desktopAccount.waiting.again")
              : t("common:desktopAccount.signIn.action")}
          </Button>
        )}
      </div>
      {error && !waiting ? (
        <p role="alert" className="mt-2 text-xs text-destructive">
          {t(`common:desktopAccount.errors.${error}`)}
        </p>
      ) : null}
    </div>
  );
}
