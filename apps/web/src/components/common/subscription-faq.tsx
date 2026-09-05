import {
  Accordion,
  AccordionContent,
  AccordionItem,
  AccordionTrigger,
} from "@/components/ui/accordion";
import { getPlanEntitlements } from "@repo/shared";
import { useTranslation } from "react-i18next";

const FAQ_KEYS = [
  "monthlyCredits",
  "modelAccess",
  "activeTasks",
  "topUps",
  "storage",
  "planChanges",
] as const;

const ACTIVE_TASK_LIMITS = {
  free: getPlanEntitlements("free").maxActiveGenerationTasks,
  starter: getPlanEntitlements("starter").maxActiveGenerationTasks,
  creator: getPlanEntitlements("creator").maxActiveGenerationTasks,
  pro: getPlanEntitlements("pro").maxActiveGenerationTasks,
  studio: getPlanEntitlements("studio").maxActiveGenerationTasks,
} as const;

export function SubscriptionFaq() {
  const { t } = useTranslation("common");

  return (
    <section className="space-y-4" aria-label={t("subscription.faq.title")}>
      <div className="flex flex-col gap-2 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <div className="text-[10px] font-semibold uppercase tracking-[0.18em] text-[color:var(--subscription-muted,rgb(255_255_255/0.45))]">
            {t("subscription.faq.eyebrow")}
          </div>
          <h2 className="mt-1 text-xl font-semibold tracking-tight text-foreground">
            {t("subscription.faq.title")}
          </h2>
        </div>
        <p className="max-w-xl text-sm leading-6 text-[color:var(--subscription-muted,hsl(var(--foreground)/0.6))]">
          {t("subscription.faq.subtitle")}
        </p>
      </div>

      <Accordion
        type="single"
        collapsible
        className="overflow-hidden rounded-2xl border border-[var(--subscription-border,rgb(255_255_255/0.1))] bg-[var(--subscription-surface,#09090a)]"
      >
        {FAQ_KEYS.map((key) => (
          <AccordionItem
            key={key}
            value={key}
            className="border-[var(--subscription-border,rgb(255_255_255/0.1))] px-1"
          >
            <AccordionTrigger className="px-4 py-4 text-left text-sm font-medium text-foreground hover:no-underline data-[state=open]:bg-[var(--subscription-subtle,rgb(255_255_255/0.03))]">
              {t(`subscription.faq.items.${key}.question`)}
            </AccordionTrigger>
            <AccordionContent className="px-4 pb-4 text-sm leading-6 text-[color:var(--subscription-muted,hsl(var(--foreground)/0.6))]">
              {t(`subscription.faq.items.${key}.answer`, ACTIVE_TASK_LIMITS)}
            </AccordionContent>
          </AccordionItem>
        ))}
      </Accordion>
    </section>
  );
}
