import { CheckIcon } from "@phosphor-icons/react";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { Button } from "@/components/ui/button";
import { openApiKeySettingsWhenReady } from "@/lib/api-keys";
import {
  type DesktopAccountState,
  type DesktopAiSource,
  runDesktopAccount,
} from "@/lib/desktop-account";
import { cn } from "@/lib/utils";
import { DesktopScreen } from "./desktop-screen";

export function AiSourceChoice({ account }: { account: DesktopAccountState }) {
  const { t } = useTranslation("common");
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);
  const choose = async (source: DesktopAiSource | null) => {
    setBusy(true);
    setFailed(false);
    const done = await runDesktopAccount((bridge) => bridge.setAiSource(source));
    setBusy(false);
    setFailed(!done);
    if (done && source === "byok") openApiKeySettingsWhenReady();
  };

  const options = [
    {
      source: "cloud",
      title: t("desktopAccount.choose.cloud.title"),
      action: t("desktopAccount.choose.cloud.action"),
      points: [
        t("desktopAccount.choose.cloud.points.setup"),
        t("desktopAccount.choose.cloud.points.models"),
        t("desktopAccount.choose.cloud.points.price"),
      ],
    },
    {
      source: "byok",
      title: t("desktopAccount.choose.keys.title"),
      action: t("desktopAccount.choose.keys.action"),
      points: [
        t("desktopAccount.choose.keys.points.price"),
        t("desktopAccount.choose.keys.points.models"),
        t("desktopAccount.choose.keys.points.storage"),
      ],
    },
  ] as const;

  return (
    <DesktopScreen title={t("desktopAccount.choose.title")}>
      <div data-ai-source-choice className="flex w-full max-w-3xl flex-col items-center">
        <p className="mt-2 text-center text-sm text-muted-foreground">
          {t("desktopAccount.choose.body")}
        </p>
        <div className="mt-8 grid w-full gap-4 sm:grid-cols-2">
          {options.map(({ source, title, action, points }) => {
            const cloud = source === "cloud";
            return (
              <section
                key={source}
                aria-labelledby={`ai-source-${source}`}
                className={cn(
                  "flex flex-col rounded-xl border bg-card p-6",
                  cloud ? "border-primary/60" : "border-border/80",
                )}
              >
                <h2 id={`ai-source-${source}`} className="text-lg font-semibold tracking-tight">
                  {title}
                </h2>
                <ul className="mt-4 mb-6 flex-1 space-y-2.5 text-sm text-muted-foreground">
                  {points.map((point) => (
                    <li key={point} className="flex gap-2.5">
                      <CheckIcon aria-hidden className="mt-0.5 size-4 shrink-0 text-foreground" />
                      <span>{point}</span>
                    </li>
                  ))}
                </ul>
                <Button
                  variant={cloud ? "default" : "outline"}
                  disabled={busy}
                  onClick={() => void choose(source)}
                >
                  {action}
                </Button>
              </section>
            );
          })}
        </div>
        <button
          type="button"
          disabled={busy}
          onClick={() => void choose(null)}
          className="mt-5 rounded-md px-3 py-2 text-sm text-muted-foreground transition-colors hover:text-foreground focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-ring disabled:opacity-50"
        >
          {t("desktopAccount.choose.skip")}
        </button>
        <div role="status" className="mt-3 min-h-5 max-w-full text-center text-xs">
          {failed ? (
            <p className="text-destructive">{t("desktopAccount.errors.failed")}</p>
          ) : account.user ? (
            <p className="truncate text-muted-foreground">
              {t("desktopAccount.choose.signedInAs", { email: account.user.email })}
            </p>
          ) : null}
        </div>
      </div>
    </DesktopScreen>
  );
}
