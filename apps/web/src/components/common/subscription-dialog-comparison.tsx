import { formatCount } from "@/i18n/format";
import {
  BERRYON_SUBSCRIPTION_PLANS,
  type BerryonSubscriptionPlan,
  GPT_IMAGE_2_MEDIUM_CREDITS_ANCHOR,
  type SubscriptionBillingInterval,
  getPlanEntitlements,
  getSubscriptionMonthlyPriceUsd,
  quoteImageCredits,
  quoteVideoCredits,
} from "@repo/shared";
import { useTranslation } from "react-i18next";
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

const MATRIX_PLANS: MatrixPlan[] = [
  FREE_MATRIX_PLAN,
  ...BERRYON_SUBSCRIPTION_PLANS.map((plan) => ({ ...plan, kind: "paid" as const })),
];

function isPaidMatrixPlan(plan: MatrixPlan): plan is BerryonSubscriptionPlan & { kind: "paid" } {
  return plan.kind === "paid";
}

function imageCount(monthlyCredits: number, creditsPerImage: number) {
  return Math.floor(monthlyCredits / creditsPerImage);
}

function videoSeconds(monthlyCredits: number, creditsPerFiveSeconds: number) {
  return Math.floor(monthlyCredits / creditsPerFiveSeconds) * SEEDANCE_SAMPLE_SECONDS;
}

function comparisonCreditDelta(monthlyCredits: number, comparisonCredits: number) {
  return (
    imageCount(monthlyCredits, GPT_IMAGE_2_MEDIUM_CREDITS_ANCHOR) -
    imageCount(comparisonCredits, GPT_IMAGE_2_MEDIUM_CREDITS_ANCHOR)
  );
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
      group: "berryon",
      values: MATRIX_PLANS.map((plan) =>
        isPaidMatrixPlan(plan)
          ? formatPlanBillingPrice(plan, billingInterval, language, t("subscription.perMonth"))
          : t("subscription.free.price"),
      ),
    },
    {
      key: "monthlyCredits",
      group: "berryon",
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
      group: "berryon",
      values: MATRIX_PLANS.map((plan) =>
        formatStorageLimit(getPlanEntitlements(plan.id).workspaceStorageLimitBytes, language),
      ),
    },
    {
      key: "standardImageOutput",
      group: "berryon",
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
      group: "berryon",
      values: MATRIX_PLANS.map((plan) =>
        isPaidMatrixPlan(plan)
          ? t("subscription.planMatrix.imageValue", {
              count: formatCount(
                imageCount(plan.monthlyCredits, BERRYON_NANO_BANANA_PRO_1K_CREDITS),
                language,
              ),
            })
          : t("subscription.planMatrix.paidOnlyValue"),
      ),
    },
    {
      key: "seedance2",
      group: "berryon",
      values: MATRIX_PLANS.map((plan) =>
        isPaidMatrixPlan(plan)
          ? t("subscription.planMatrix.videoValue", {
              count: formatCount(
                videoSeconds(plan.monthlyCredits, BERRYON_SEEDANCE_2_720P_CREDITS_PER_5S),
                language,
              ),
            })
          : t("subscription.planMatrix.paidOnlyValue"),
      ),
    },
    {
      key: "sameTierAdvantage",
      group: "reference",
      values: MATRIX_PLANS.map((plan) => {
        if (!isPaidMatrixPlan(plan)) return t("subscription.planMatrix.notApplicableValue");
        const lovartComparison = plan.lovartComparison;
        if (!lovartComparison) return t("subscription.planMatrix.noDirectComparison");
        return t("subscription.planMatrix.advantageValue", {
          count: formatCount(
            comparisonCreditDelta(plan.monthlyCredits, lovartComparison.credits),
            language,
          ),
        });
      }),
    },
  ] as const;

  return (
    <div className="overflow-hidden rounded-2xl border border-white/10 bg-[#09090a] shadow-[0_28px_80px_rgba(0,0,0,0.42)]">
      <div className="overflow-x-auto">
        <table className="w-full min-w-[1040px] border-separate border-spacing-0 text-sm">
          <thead>
            <tr className="text-left">
              <th className="sticky left-0 z-10 w-[220px] border-b border-white/10 bg-[#09090a] px-5 py-4 text-[11px] font-semibold uppercase tracking-[0.16em] text-white/45">
                {t("subscription.planMatrix.headers.feature")}
              </th>
              {MATRIX_PLANS.map((plan) => (
                <th
                  key={plan.id}
                  className={`border-b border-white/10 px-5 py-4 ${
                    isPaidMatrixPlan(plan) ? "bg-white/[0.025]" : "bg-white/[0.015] opacity-75"
                  }`}
                >
                  <div className="flex flex-wrap items-center gap-2 text-base font-semibold text-foreground">
                    {t(`subscription.plans.${plan.id}.name`)}
                  </div>
                  <p className="mt-1 text-xs font-normal text-foreground/50">
                    {isPaidMatrixPlan(plan)
                      ? formatPlanBillingPrice(
                          plan,
                          billingInterval,
                          language,
                          t("subscription.perMonth"),
                        )
                      : t("subscription.free.price")}
                  </p>
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {matrixRows.map((row) => (
              <tr key={row.key}>
                <th
                  className={`sticky left-0 z-10 border-b border-white/10 px-5 py-4 text-left text-sm font-medium ${
                    row.group === "reference"
                      ? "bg-white/[0.05] text-white/75"
                      : "bg-[#09090a] text-foreground"
                  }`}
                >
                  <div className="flex items-center gap-3">
                    <span
                      className={`h-1.5 w-1.5 rounded-full ${
                        row.group === "reference" ? "bg-white/55" : "bg-white/75"
                      }`}
                      aria-hidden
                    />
                    {t(`subscription.planMatrix.rows.${row.key}`)}
                  </div>
                </th>
                {MATRIX_PLANS.map((plan, index) => (
                  <td
                    key={`${row.key}-${plan.id}`}
                    className={`border-b border-white/10 px-5 py-4 text-sm leading-6 ${
                      row.group === "reference"
                        ? "bg-white/[0.035] text-white/75"
                        : "text-foreground/60"
                    }`}
                  >
                    {row.values[index]}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
