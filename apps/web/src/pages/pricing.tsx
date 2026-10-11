import { Coins, Lightning } from "@phosphor-icons/react";
import { useTranslation } from "react-i18next";
import { useSearchParams } from "react-router";
import { RechargePricingContent } from "@/components/common/recharge-dialog";
import { SubscriptionPricingContent } from "@/components/common/subscription-dialog";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";

type PricingTab = "subscription" | "credits";

export function PricingPage() {
  const { t } = useTranslation("public");
  const [searchParams, setSearchParams] = useSearchParams();
  const tab: PricingTab = searchParams.get("tab") === "subscription" ? "subscription" : "credits";
  const setTab = (value: PricingTab) =>
    setSearchParams(
      (params) => {
        params.set("tab", value);
        return params;
      },
      { replace: true },
    );

  return (
    <div className="container mx-auto px-4 py-10 sm:px-6">
      <div className="mx-auto max-w-6xl">
        <div className="mb-6 flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
          <div>
            <p className="text-[11px] font-medium uppercase tracking-[0.2em] text-muted-foreground">
              {t("public:pricingPage.eyebrow")}
            </p>
            <h1 className="mt-2 text-3xl font-semibold tracking-tight sm:text-4xl">
              {t("public:pricingPage.title")}
            </h1>
            <p className="mt-2 max-w-2xl text-sm leading-6 text-muted-foreground">
              {t("public:pricingPage.description")}
            </p>
          </div>
        </div>

        <Tabs value={tab} onValueChange={(value) => setTab(value as PricingTab)} className="w-full">
          <TabsList className="mb-6 h-12 rounded-full border border-border bg-muted/40 p-1">
            <TabsTrigger value="subscription" className="h-10 rounded-full px-5">
              <Lightning className="mr-2 h-4 w-4" weight="fill" />
              {t("public:pricingPage.tabs.subscription")}
            </TabsTrigger>
            <TabsTrigger value="credits" className="h-10 rounded-full px-5">
              <Coins className="mr-2 h-4 w-4" weight="fill" />
              {t("public:pricingPage.tabs.credits")}
            </TabsTrigger>
          </TabsList>

          <TabsContent
            value="subscription"
            className="mt-0 data-[state=inactive]:hidden"
            forceMount
          >
            <SubscriptionPricingContent onOpenRecharge={() => setTab("credits")} />
          </TabsContent>

          <TabsContent value="credits" className="mt-0 data-[state=inactive]:hidden" forceMount>
            <RechargePricingContent
              isActive={tab === "credits"}
              onOpenSubscription={() => setTab("subscription")}
            />
          </TabsContent>
        </Tabs>
      </div>
    </div>
  );
}
