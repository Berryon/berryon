import { Sparkle } from "@phosphor-icons/react";
import {
  BERRYON_SUBSCRIPTION_EARLY_BIRD_DISCOUNT_PERCENT,
  BERRYON_SUBSCRIPTION_PLANS,
  type BerryonSubscriptionPlan,
  GPT_IMAGE_2_MEDIUM_CREDITS_ANCHOR,
  getPlanEntitlements,
  getSubscriptionListMonthlyPriceUsd,
  getSubscriptionMonthlyPriceUsd,
  quoteImageCredits,
  quoteVideoCredits,
  type SubscriptionBillingInterval,
} from "@repo/shared";
import { useTranslation } from "react-i18next";
import { formatCount } from "@/i18n/format";
import { cn } from "@/lib/utils";
import { formatPlanPrice } from "./subscription-price";

const SEEDANCE_SAMPLE_SECONDS = 5;

const BERRYON_NANO_BANANA_PRO_1K_CREDITS = quoteImageCredits({
  modelId: "nano-banana-pro",
  imageSize: "1K",
}).finalCredits;
const BERRYON_SEEDANCE_2_720P_CREDITS_PER_5S = quoteVideoCredits({
  modelId: "seedance-2.0",
  duration: SEEDANCE_SAMPLE_SECONDS,
  resolution: "720p",
}).finalCredits;

const FREE_MATRIX_PLAN = {
  id: "free",
  kind: "free",
  monthlyPriceUsd: 0,
  monthlyCredits: 0,
} as const;

type MatrixPlan = typeof FREE_MATRIX_PLAN | (BerryonSubscriptionPlan & { kind: "paid" });
type MatrixTone = "free" | "starter" | "pro";

const MATRIX_PLANS: MatrixPlan[] = [
  FREE_MATRIX_PLAN,
  ...BERRYON_SUBSCRIPTION_PLANS.map((plan) => ({ ...plan, kind: "paid" as const })),
];

const MATRIX_TONE_STYLES: Record<
  MatrixTone,
  { header: string; title: string; cell: string; value: string; keyValue: string }
> = {
  free: {
    header: "bg-[var(--subscription-subtle,rgb(255_255_255/0.012))]",
    title: "text-[color:var(--subscription-muted,rgb(255_255_255/0.45))]",
    cell: "bg-[var(--subscription-surface,rgb(255_255_255/0.008))]",
    value: "text-[color:var(--subscription-muted,rgb(255_255_255/0.38))]",
    keyValue: "font-medium text-[color:var(--subscription-muted,rgb(255_255_255/0.48))]",
  },
  starter: {
    header:
      "bg-[var(--subscription-starter-soft,rgba(142,203,255,0.055))] shadow-[var(--subscription-shadow,inset_0_1px_0_rgba(142,203,255,0.5))]",
    title: "text-[color:var(--subscription-starter,#a9d8ff)]",
    cell: "bg-[var(--subscription-starter-soft,rgba(142,203,255,0.025))]",
    value: "text-[color:var(--subscription-starter,rgb(184_221_255/0.65))]",
    keyValue: "font-semibold text-[color:var(--subscription-starter,#a9d8ff)]",
  },
  pro: {
    header:
      "bg-[var(--subscription-pro-soft,rgba(232,207,121,0.055))] shadow-[var(--subscription-shadow,inset_0_1px_0_rgba(232,207,121,0.48))]",
    title: "text-[color:var(--subscription-pro,#f2dc98)]",
    cell: "bg-[var(--subscription-pro-soft,rgba(232,207,121,0.025))]",
    value: "text-[color:var(--subscription-pro,rgb(244_230_184/0.65))]",
    keyValue: "font-semibold text-[color:var(--subscription-pro,#f2dc98)]",
  },
};

const KEY_VALUE_ROWS = new Set([
  "monthlyPrice",
  "unitPrice",
  "monthlyCredits",
  "workspaceStorage",
  "activeTasks",
]);

function isPaidMatrixPlan(plan: MatrixPlan): plan is BerryonSubscriptionPlan & { kind: "paid" } {
  return plan.kind === "paid";
}

function getMatrixTone(plan: MatrixPlan): MatrixTone {
  if (!isPaidMatrixPlan(plan)) return "free";
  return plan.id === "starter" ? "starter" : "pro";
}

function imageCount(monthlyCredits: number, creditsPerImage: number) {
  return Math.floor(monthlyCredits / creditsPerImage);
}

function videoSeconds(monthlyCredits: number, creditsPerFiveSeconds: number) {
  return Math.floor(monthlyCredits / creditsPerFiveSeconds) * SEEDANCE_SAMPLE_SECONDS;
}

function formatStorageLimit(bytes: number, language: "zh-CN" | "en") {
  return `${formatCount(bytes / 1024 / 1024 / 1024, language)} GB`;
}

function formatPlanBillingPrice(
  plan: BerryonSubscriptionPlan,
  billingInterval: SubscriptionBillingInterval,
  language: "zh-CN" | "en",
  perMonthLabel: string,
) {
  return `${formatPlanPrice(getSubscriptionMonthlyPriceUsd(plan, billingInterval), language)}${perMonthLabel}`;
}

function formatPlanCreditRate(
  plan: BerryonSubscriptionPlan,
  billingInterval: SubscriptionBillingInterval,
  language: "zh-CN" | "en",
) {
  const pricePerHundredCredits =
    (getSubscriptionMonthlyPriceUsd(plan, billingInterval) / plan.monthlyCredits) * 100;
  return formatPlanPrice(pricePerHundredCredits, language);
}

export function PlanMatrix({
  language,
  billingInterval,
}: {
  language: "zh-CN" | "en";
  billingInterval: SubscriptionBillingInterval;
}) {
  const { t } = useTranslation("common");

  const matrixRows = [
    {
      key: "monthlyPrice",
      values: MATRIX_PLANS.map((plan) =>
        isPaidMatrixPlan(plan)
          ? formatPlanBillingPrice(plan, billingInterval, language, t("subscription.perMonth"))
          : t("subscription.free.price"),
      ),
    },
    {
      key: "unitPrice",
      values: MATRIX_PLANS.map((plan) =>
        isPaidMatrixPlan(plan)
          ? formatPlanCreditRate(plan, billingInterval, language)
          : t("subscription.planMatrix.notApplicableValue"),
      ),
    },
    {
      key: "monthlyCredits",
      values: MATRIX_PLANS.map((plan) =>
        isPaidMatrixPlan(plan)
          ? t("subscription.planMatrix.creditValue", {
              count: formatCount(plan.monthlyCredits, language),
            })
          : t("subscription.planMatrix.freeMonthlyCredits"),
      ),
    },
    {
      key: "workspaceStorage",
      values: MATRIX_PLANS.map((plan) =>
        formatStorageLimit(getPlanEntitlements(plan.id).workspaceStorageLimitBytes, language),
      ),
    },
    {
      key: "activeTasks",
      values: MATRIX_PLANS.map((plan) =>
        t("subscription.planMatrix.activeTasksValue", {
          count: formatCount(getPlanEntitlements(plan.id).maxActiveGenerationTasks, language),
        }),
      ),
    },
    {
      key: "modelAccess",
      values: MATRIX_PLANS.map((plan) =>
        t(`subscription.planMatrix.modelAccessValues.${getMatrixTone(plan)}`),
      ),
    },
    {
      key: "standardImageOutput",
      values: MATRIX_PLANS.map((plan) =>
        isPaidMatrixPlan(plan)
          ? t("subscription.planMatrix.imageValue", {
              count: formatCount(
                imageCount(plan.monthlyCredits, GPT_IMAGE_2_MEDIUM_CREDITS_ANCHOR),
                language,
              ),
            })
          : t("subscription.planMatrix.freeOutputValue"),
      ),
    },
    {
      key: "nanoBananaPro",
      values: MATRIX_PLANS.map((plan) =>
        isPaidMatrixPlan(plan)
          ? t("subscription.planMatrix.imageValue", {
              count: formatCount(
                imageCount(plan.monthlyCredits, BERRYON_NANO_BANANA_PRO_1K_CREDITS),
                language,
              ),
            })
          : t("subscription.planMatrix.withCreditsValue"),
      ),
    },
    {
      key: "seedance2",
      values: MATRIX_PLANS.map((plan) =>
        isPaidMatrixPlan(plan)
          ? t("subscription.planMatrix.videoValue", {
              count: formatCount(
                videoSeconds(plan.monthlyCredits, BERRYON_SEEDANCE_2_720P_CREDITS_PER_5S),
                language,
              ),
            })
          : t("subscription.planMatrix.withCreditsValue"),
      ),
    },
  ] as const;

  return (
    <div className="overflow-hidden rounded-2xl border border-[var(--subscription-border,rgb(255_255_255/0.1))] bg-[var(--subscription-surface,#09090a)] shadow-[var(--subscription-shadow,0_28px_80px_rgba(0,0,0,0.42))]">
      <div className="flex flex-wrap items-center gap-2 border-b border-[var(--subscription-border,rgb(255_255_255/0.1))] px-5 py-3">
        <span className="inline-flex items-center gap-1 rounded-full border border-[var(--subscription-border,rgb(232_207_121/0.3))] bg-[var(--subscription-pro-soft,rgba(232,207,121,0.12))] px-2.5 py-1 text-[11px] font-semibold text-[color:var(--subscription-pro,#f2dc98)]">
          <Sparkle className="h-3 w-3 shrink-0" weight="fill" aria-hidden />
          {t("subscription.billing.earlyBirdPrice", {
            percent: BERRYON_SUBSCRIPTION_EARLY_BIRD_DISCOUNT_PERCENT,
          })}
        </span>
      </div>
      <div className="overflow-x-auto">
        <table className="w-full min-w-[1040px] border-separate border-spacing-0 text-sm">
          <thead>
            <tr className="text-left">
              <th className="sticky left-0 z-10 w-[220px] border-b border-[var(--subscription-border,rgb(255_255_255/0.1))] bg-[var(--subscription-surface,#09090a)] px-5 py-4 text-[11px] font-semibold uppercase tracking-[0.16em] text-[color:var(--subscription-muted,rgb(255_255_255/0.45))]">
                {t("subscription.planMatrix.headers.feature")}
              </th>
              {MATRIX_PLANS.map((plan) => {
                const toneStyles = MATRIX_TONE_STYLES[getMatrixTone(plan)];
                return (
                  <th
                    key={plan.id}
                    className={cn(
                      "border-b border-[var(--subscription-border,rgb(255_255_255/0.1))] px-5 py-4",
                      toneStyles.header,
                    )}
                  >
                    <div
                      className={cn(
                        "flex flex-wrap items-center gap-2 text-base font-semibold",
                        toneStyles.title,
                      )}
                    >
                      {t(`subscription.plans.${plan.id}.name`)}
                    </div>
                    <p className={cn("mt-1 text-xs font-normal", toneStyles.value)}>
                      {isPaidMatrixPlan(plan) ? (
                        <>
                          <span className="mr-1.5 line-through opacity-70">
                            {`${formatPlanPrice(
                              getSubscriptionListMonthlyPriceUsd(plan, billingInterval),
                              language,
                            )}${t("subscription.perMonth")}`}
                          </span>
                          {formatPlanBillingPrice(
                            plan,
                            billingInterval,
                            language,
                            t("subscription.perMonth"),
                          )}
                        </>
                      ) : (
                        t("subscription.free.price")
                      )}
                    </p>
                  </th>
                );
              })}
            </tr>
          </thead>
          <tbody>
            {matrixRows.map((row) => (
              <tr key={row.key}>
                <th className="sticky left-0 z-10 border-b border-[var(--subscription-border,rgb(255_255_255/0.1))] bg-[var(--subscription-surface,#09090a)] px-5 py-4 text-left text-sm font-medium text-foreground">
                  <div className="flex items-center gap-3">
                    <span
                      className="h-1.5 w-1.5 rounded-full bg-[var(--subscription-muted,rgb(255_255_255/0.75))]"
                      aria-hidden
                    />
                    {t(`subscription.planMatrix.rows.${row.key}`)}
                  </div>
                </th>
                {MATRIX_PLANS.map((plan, index) => {
                  const toneStyles = MATRIX_TONE_STYLES[getMatrixTone(plan)];
                  return (
                    <td
                      key={`${row.key}-${plan.id}`}
                      className={cn(
                        "border-b border-[var(--subscription-border,rgb(255_255_255/0.1))] px-5 py-4 text-sm leading-6 tabular-nums",
                        toneStyles.cell,
                        KEY_VALUE_ROWS.has(row.key) ? toneStyles.keyValue : toneStyles.value,
                      )}
                    >
                      {row.values[index]}
                    </td>
                  );
                })}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
