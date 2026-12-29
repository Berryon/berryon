import { useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { BerryonLoader } from "@/components/common/berryon-loader";
import { Button } from "@/components/ui/button";
import { SUPPORTED_LANGUAGES } from "@/i18n/config";
import { normalizeLanguage } from "@/i18n/language";
import { DESKTOP_RELEASES_URL } from "@/lib/community-link";
import {
  type DesktopAccountBridge,
  type DesktopAccountState,
  reopenSignIn,
  runDesktopAccount,
} from "@/lib/desktop-account";
import { DesktopScreen } from "./desktop-screen";

export function DesktopSignIn({
  account,
  onReload,
}: {
  account: DesktopAccountState | null;
  onReload: () => void;
}) {
  const { t, i18n } = useTranslation("common");
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);
  const [reopening, setReopening] = useState(false);
  const latest = useRef<unknown>(null);
  const run = async (action: (bridge: DesktopAccountBridge) => Promise<void>) => {
    latest.current = action;
    setBusy(true);
    setFailed(false);
    const done = await runDesktopAccount(action);
    if (latest.current !== action) return;
    setBusy(false);
    setFailed(!done);
  };
  const signIn = () => void run((bridge) => bridge.signIn());

  const reopen = async () => {
    setReopening(true);
    await run(reopenSignIn);
    setReopening(false);
  };

  const waiting =
    account?.status === "connecting" ||
    (reopening && account?.status !== "signed_in" && !account?.error);
  const verify = account?.status === "verification_required";
  const outdated = !waiting && account?.error === "client_outdated";
  let screen: "loadFailed" | "signIn" | "waiting" | "verify" = "signIn";
  if (!account) screen = "loadFailed";
  else if (waiting) screen = "waiting";
  else if (verify) screen = "verify";

  let problem: string | null = null;
  if (!waiting && account?.error) problem = t(`desktopAccount.errors.${account.error}`);
  else if (verify && account?.offline) problem = t("desktopAccount.errors.network");
  else if (failed) problem = t("desktopAccount.errors.failed");

  let actions = (
    <Button size="lg" className="w-full" disabled={busy} onClick={signIn}>
      {t("desktopAccount.signIn.action")}
    </Button>
  );
  let secondary = (
    <p className="text-xs text-muted-foreground">{t("desktopAccount.signIn.methods")}</p>
  );
  if (!account) {
    actions = (
      <Button size="lg" className="w-full" onClick={onReload}>
        {t("desktopAccount.loadFailed.action")}
      </Button>
    );
    secondary = <span />;
  } else if (waiting) {
    actions = (
      <Button size="lg" variant="outline" className="w-full" onClick={reopen}>
        {t("desktopAccount.waiting.again")}
      </Button>
    );
    secondary = (
      <Button
        size="sm"
        variant="ghost"
        onClick={() => {
          setReopening(false);
          void run((bridge) => bridge.cancelSignIn());
        }}
      >
        {t("desktopAccount.waiting.cancel")}
      </Button>
    );
  } else if (outdated) {
    actions = (
      <Button asChild size="lg" className="w-full">
        <a href={DESKTOP_RELEASES_URL} target="_blank" rel="noreferrer">
          {t("desktopAccount.outdated.action")}
        </a>
      </Button>
    );
    secondary = (
      <Button size="sm" variant="ghost" disabled={busy} onClick={signIn}>
        {t("desktopAccount.outdated.retry")}
      </Button>
    );
  } else if (verify) {
    actions = (
      <Button
        size="lg"
        className="w-full"
        disabled={busy}
        onClick={() => void run((bridge) => bridge.refresh())}
      >
        {t("desktopAccount.verify.action")}
      </Button>
    );
    secondary = (
      <Button size="sm" variant="ghost" disabled={busy} onClick={signIn}>
        {t("desktopAccount.verify.other")}
      </Button>
    );
  }

  const language = normalizeLanguage(i18n.resolvedLanguage);
  const otherLanguage = SUPPORTED_LANGUAGES.find((item) => item !== language) ?? language;
  return (
    <DesktopScreen title={t(`desktopAccount.${screen}.title`)}>
      <div data-desktop-sign-in={screen} className="flex w-full max-w-sm flex-col items-center">
        <div className="mt-2 min-h-11 text-center text-sm leading-relaxed text-balance text-muted-foreground">
          <p>{t(`desktopAccount.${screen}.body`)}</p>
          {account ? <p>{t("desktopAccount.signIn.local")}</p> : null}
        </div>
        <div className="mt-6 w-full max-w-[300px]">{actions}</div>
        <div className="mt-2 flex h-9 items-center justify-center">{secondary}</div>
        <div
          role={problem ? "alert" : "status"}
          className="mt-3 flex min-h-10 items-start justify-center text-center text-sm"
        >
          {problem ? <p className="text-destructive">{problem}</p> : null}
          {waiting && !problem ? <BerryonLoader size="inline" /> : null}
        </div>
        <button
          type="button"
          lang={otherLanguage}
          onClick={() => void i18n.changeLanguage(otherLanguage)}
          className="mt-6 rounded-md px-2 py-1 text-xs text-muted-foreground transition-colors hover:text-foreground focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-ring"
        >
          {t(`languageSwitcher.options.${otherLanguage}`)}
        </button>
      </div>
    </DesktopScreen>
  );
}
