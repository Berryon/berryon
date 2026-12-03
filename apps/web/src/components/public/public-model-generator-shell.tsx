import { Sparkle, WarningCircle } from "@phosphor-icons/react";
import type { ReactNode, RefObject } from "react";
import { BerryonLoader } from "@/components/common/berryon-loader";
import { MarketingAuthModal } from "../../../marketing/components/marketing/MarketingAuthModal";
import { accountCopy } from "../../../marketing/data/locales/account";
import { componentCopy } from "../../../marketing/data/locales/components";
import { getLocalizedPath, type MarketingLocale } from "../../../marketing/lib/i18n";

export type PublicModelGeneratorPaywall = false | "credits" | "subscription";

export type PublicModelGeneratorModeTabs = {
  disabled?: boolean;
  items: ReadonlyArray<{ id: string; label: string }>;
  onChange: (id: string) => void;
  testId?: string;
  value: string;
};

type Props = {
  authModalOpen: boolean;
  busy: boolean;
  children: ReactNode;
  className: string;
  consoleLabel: string;
  dataHydrated?: boolean;
  dataModel?: string;
  disabledHint?: string | null;
  error?: string | null;
  footer?: ReactNode;
  formMode?: "form" | "button";
  isSignedIn: boolean;
  locale: MarketingLocale;
  modeTabs?: PublicModelGeneratorModeTabs;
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
  submitBadge?: ReactNode;
  submitDisabled: boolean;
  submitLabel: string;
  title: string;
};

/**
 * Single shared workbench shell for every public image and video model generator.
 * Owns layout, top mode tabs, submit button locking/loading visuals, disabled hints,
 * status/error/paywall banners, and the sign-in modal so individual models only supply
 * parameter controls and preview.
 */
export function PublicModelGeneratorShell({
  authModalOpen,
  busy,
  children,
  className,
  consoleLabel,
  dataHydrated,
  dataModel,
  disabledHint,
  error,
  footer,
  formMode = "form",
  isSignedIn,
  locale,
  modeTabs,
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
  submitBadge,
  submitDisabled,
  submitLabel,
  title,
}: Props) {
  const showDisabledHint = Boolean(disabledHint) && submitDisabled && !busy && !error;

  const controlsContent = (
    <>
      <div className="public-model-rail-body">
        <p className="font-bold text-[0.68rem] text-muted-foreground tracking-[0.18em]">
          {consoleLabel}
        </p>
        <h2 className="mt-1.5 font-serif text-2xl leading-snug">{title}</h2>
        {modeTabs && modeTabs.items.length > 1 ? (
          <div
            className="mt-4 grid gap-1 rounded-xl border border-border/75 bg-muted/50 p-1 text-xs"
            data-testid={modeTabs.testId ?? "model-generator-mode-tabs"}
            role="tablist"
            style={{ gridTemplateColumns: `repeat(${modeTabs.items.length}, minmax(0, 1fr))` }}
          >
            {modeTabs.items.map((item) => {
              const active = item.id === modeTabs.value;
              return (
                <button
                  aria-selected={active}
                  className={
                    active
                      ? "rounded-lg bg-background px-2.5 py-2 font-semibold text-foreground shadow-xs transition-colors"
                      : "rounded-lg px-2.5 py-2 font-medium text-muted-foreground transition-colors hover:text-foreground disabled:opacity-50"
                  }
                  data-testid={`${modeTabs.testId ?? "model-generator-mode"}-${item.id}`}
                  disabled={modeTabs.disabled}
                  key={item.id}
                  onClick={() => modeTabs.onChange(item.id)}
                  role="tab"
                  type="button"
                >
                  {item.label}
                </button>
              );
            })}
          </div>
        ) : null}
        {children}
      </div>
      <div className="public-model-rail-footer">
        <button
          className="inline-flex h-12 w-full items-center justify-center gap-2 rounded-xl bg-primary px-5 font-semibold text-primary-foreground text-sm transition-opacity disabled:cursor-not-allowed disabled:opacity-45"
          data-testid="model-generator-submit"
          disabled={submitDisabled}
          onClick={formMode === "button" ? () => void onSubmit() : undefined}
          type={formMode === "form" ? "submit" : "button"}
        >
          {busy ? (
            <BerryonLoader size="inline" />
          ) : showSubmitIcon ? (
            <Sparkle className="h-4 w-4 shrink-0" />
          ) : null}
          {submitLabel}
          {submitBadge && !busy ? (
            <span className="ml-1 rounded-full bg-primary-foreground/15 px-2 py-0.5 font-medium text-xs">
              {submitBadge}
            </span>
          ) : null}
        </button>
        {showDisabledHint ? (
          <p
            className="mt-2.5 flex items-center gap-1.5 text-muted-foreground text-xs leading-5"
            data-testid="model-generator-disabled-hint"
          >
            <WarningCircle className="h-3.5 w-3.5 shrink-0" />
            <span>{disabledHint}</span>
          </p>
        ) : null}
        {statusMessage ? (
          <p
            className="mt-3 text-muted-foreground text-sm"
            data-testid={statusTestId}
            role="status"
          >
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
      </div>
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
      <div className="public-model-workbench overflow-hidden rounded-[1.75rem] border border-border/80 bg-card/60 p-4 shadow-[0_20px_60px_-24px_rgba(15,23,42,0.16)]">
        <div className="public-model-grid">
          {formMode === "form" ? (
            <form
              className="public-model-rail"
              onSubmit={(event) => {
                event.preventDefault();
                void onSubmit();
              }}
            >
              {controlsContent}
            </form>
          ) : (
            <div className="public-model-rail">{controlsContent}</div>
          )}
          <div className="public-model-stage-wrap">{previewPanel}</div>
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
