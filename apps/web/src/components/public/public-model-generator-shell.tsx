import { Sparkle } from "@phosphor-icons/react";
import type { ReactNode, RefObject } from "react";
import { BerryonLoader } from "@/components/common/berryon-loader";
import { MarketingAuthModal } from "../../../marketing/components/marketing/MarketingAuthModal";
import { accountCopy } from "../../../marketing/data/locales/account";
import { componentCopy } from "../../../marketing/data/locales/components";
import { getLocalizedPath, type MarketingLocale } from "../../../marketing/lib/i18n";

export type PublicModelGeneratorPaywall = false | "credits" | "subscription";

type Props = {
  authModalOpen: boolean;
  busy: boolean;
  children: ReactNode;
  className: string;
  consoleLabel: string;
  dataHydrated?: boolean;
  dataModel?: string;
  error?: string | null;
  footer?: ReactNode;
  formMode?: "form" | "button";
  isSignedIn: boolean;
  locale: MarketingLocale;
  onAuthenticated: () => Promise<void>;
  onAuthOpenChange: (open: boolean) => void;
  onSubmit: () => void | Promise<void>;
  paywall?: PublicModelGeneratorPaywall;
  paywallPlansLabel?: string;
  previewPanel: ReactNode;
  sectionRef?: RefObject<HTMLElement | null>;
  showSubmitIcon?: boolean;
  statusMessage?: string | null;
  statusTestId?: string;
  submitDisabled: boolean;
  submitLabel: string;
  title: string;
};

/**
 * Single shared workbench shell for every public image and video model generator.
 * Owns layout, submit button locking/loading visuals, status/error/paywall banners,
 * and the sign-in modal so individual models only supply parameter controls and preview.
 */
export function PublicModelGeneratorShell({
  authModalOpen,
  busy,
  children,
  className,
  consoleLabel,
  dataHydrated,
  dataModel,
  error,
  footer,
  formMode = "form",
  isSignedIn,
  locale,
  onAuthenticated,
  onAuthOpenChange,
  onSubmit,
  paywall = false,
  paywallPlansLabel,
  previewPanel,
  sectionRef,
  showSubmitIcon = false,
  statusMessage,
  statusTestId,
  submitDisabled,
  submitLabel,
  title,
}: Props) {
  const controlsContent = (
    <>
      <p className="font-bold text-[0.68rem] text-muted-foreground tracking-[0.18em]">
        {consoleLabel}
      </p>
      <h2 className="mt-2 font-serif text-3xl leading-tight">{title}</h2>
      {children}
      <button
        className="mt-5 inline-flex h-12 items-center justify-center gap-2 rounded-xl bg-primary px-6 font-semibold text-primary-foreground text-sm disabled:cursor-not-allowed disabled:opacity-40"
        data-testid="model-generator-submit"
        disabled={submitDisabled}
        onClick={formMode === "button" ? () => void onSubmit() : undefined}
        type={formMode === "form" ? "submit" : "button"}
      >
        {busy ? (
          <BerryonLoader size="inline" />
        ) : showSubmitIcon ? (
          <Sparkle className="h-4 w-4" />
        ) : null}
        {submitLabel}
      </button>
      {statusMessage ? (
        <p className="mt-3 text-muted-foreground text-sm" data-testid={statusTestId} role="status">
          {statusMessage}
        </p>
      ) : null}
      {error ? (
        <p
          className="mt-3 text-destructive text-sm"
          data-testid="model-generator-error"
          role="alert"
        >
          {error}
        </p>
      ) : null}
      {paywall ? (
        <a
          className="mt-2 text-sm underline"
          href={getLocalizedPath(`/pricing?tab=${paywall}`, locale)}
        >
          {paywall === "subscription"
            ? (paywallPlansLabel ?? accountCopy[locale].buyCredits)
            : accountCopy[locale].buyCredits}
        </a>
      ) : null}
    </>
  );

  return (
    <section
      className={className}
      data-hydrated={dataHydrated === undefined ? undefined : dataHydrated ? "true" : "false"}
      data-model={dataModel}
      data-testid="model-generator"
      id="model-generator"
      ref={sectionRef}
    >
      <div className="public-tool-workbench overflow-hidden rounded-[1.75rem] border border-border/75 bg-card/45 p-4 shadow-[0_28px_110px_rgba(0,0,0,0.12)]">
        <div className="public-tool-grid">
          {formMode === "form" ? (
            <form
              className="flex min-w-0 flex-col rounded-[1.35rem] bg-background/70 p-5"
              onSubmit={(event) => {
                event.preventDefault();
                void onSubmit();
              }}
            >
              {controlsContent}
            </form>
          ) : (
            <div className="flex min-w-0 flex-col rounded-[1.35rem] bg-background/70 p-5">
              {controlsContent}
            </div>
          )}
          <div className="min-w-0">{previewPanel}</div>
        </div>
        {footer}
      </div>
      <MarketingAuthModal
        copy={componentCopy[locale].marketingToolRunner.auth}
        onAuthenticated={onAuthenticated}
        onOpenChange={onAuthOpenChange}
        open={authModalOpen && !isSignedIn}
      />
    </section>
  );
}
