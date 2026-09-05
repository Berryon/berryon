import { Check, EnvelopeSimple } from "@phosphor-icons/react";
import { useTranslation } from "react-i18next";

const VALUE_STRIP_KEYS = ["sameAccess", "monthlyRefresh", "topUp"] as const;

export function EnterpriseContactCard() {
  const { t } = useTranslation("common");
  const featureKeys = ["customCredits", "training", "support"] as const;

  return (
    <article className="flex min-h-[590px] flex-col rounded-2xl border border-[var(--subscription-border,rgb(255_255_255/0.1))] bg-[var(--subscription-surface,#09090a)] p-5 transition-[border-color,transform] duration-200 hover:-translate-y-0.5 hover:border-[var(--subscription-border,rgb(255_255_255/0.2))]">
      <div className="flex h-7 items-start justify-between gap-3">
        <span className="text-[10px] font-semibold uppercase tracking-[0.18em] text-[color:var(--subscription-muted,rgb(255_255_255/0.45))]">
          {t("subscription.enterprise.eyebrow")}
        </span>
        <span className="rounded-full border border-[var(--subscription-border,rgb(255_255_255/0.1))] bg-[var(--subscription-subtle,rgb(255_255_255/0.04))] px-2.5 py-1 text-xs font-semibold text-[color:var(--subscription-muted,rgb(255_255_255/0.6))]">
          {t("subscription.badges.custom")}
        </span>
      </div>
      <div className="mt-5 min-h-[58px]">
        <h3 className="text-xl font-semibold tracking-tight">
          {t("subscription.enterprise.title")}
        </h3>
        <p className="mt-1 text-sm leading-5 text-[color:var(--subscription-muted,hsl(var(--foreground)/0.6))]">
          {t("subscription.enterprise.subtitle")}
        </p>
      </div>
      <div className="mt-8 border-y border-[var(--subscription-border,rgb(255_255_255/0.1))] py-6">
        <p className="text-4xl font-semibold tracking-tight">
          {t("subscription.enterprise.letsTalk")}
        </p>
        <p className="mt-2 text-sm text-[color:var(--subscription-muted,hsl(var(--foreground)/0.5))]">
          {t("subscription.enterprise.customTerms")}
        </p>
      </div>
      <ul className="mt-8 space-y-5">
        {featureKeys.map((key) => (
          <li key={key} className="flex gap-3">
            <Check
              className="mt-0.5 h-4 w-4 shrink-0 text-[color:var(--subscription-text,rgb(255_255_255/0.75))]"
              aria-hidden
            />
            <div>
              <div className="text-sm font-medium text-[color:var(--subscription-text,rgb(255_255_255/0.8))]">
                {t(`subscription.enterprise.items.${key}.label`)}
              </div>
              <div className="mt-1 text-xs leading-5 text-[color:var(--subscription-muted,rgb(255_255_255/0.45))]">
                {t(`subscription.enterprise.items.${key}.body`)}
              </div>
            </div>
          </li>
        ))}
      </ul>
      <a
        href="mailto:hello@berryon.art?subject=Berryon%20Enterprise%20plan"
        className="mt-auto inline-flex h-11 items-center justify-center gap-2 rounded-xl border border-[var(--subscription-border,rgb(255_255_255/0.15))] bg-[var(--subscription-selected,rgb(255_255_255/0.06))] px-4 text-sm font-semibold text-[color:var(--subscription-text,#fff)] transition-colors hover:bg-[var(--subscription-selected,rgb(255_255_255/0.1))] focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-ring"
      >
        {t("subscription.enterprise.cta")}
        <EnvelopeSimple className="h-4 w-4" aria-hidden />
      </a>
    </article>
  );
}

export function ValueStrip() {
  const { t } = useTranslation("common");

  return (
    <div className="grid gap-2 rounded-2xl border border-[var(--subscription-border,rgb(255_255_255/0.1))] bg-[var(--subscription-subtle,rgb(255_255_255/0.025))] p-2 md:grid-cols-3">
      {VALUE_STRIP_KEYS.map((key) => (
        <div key={key} className="flex items-center gap-2 rounded-xl px-3 py-2">
          <Check
            className="h-3.5 w-3.5 shrink-0 text-[color:var(--subscription-text,rgb(255_255_255/0.75))]"
            aria-hidden
          />
          <span className="text-sm font-medium text-[color:var(--subscription-text,rgb(255_255_255/0.75))]">
            {t(`subscription.valueStrip.${key}`)}
          </span>
        </div>
      ))}
    </div>
  );
}
