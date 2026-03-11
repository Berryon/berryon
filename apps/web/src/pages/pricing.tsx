import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardFooter,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { api } from "@/lib/api";
import { useSession } from "@/lib/auth-client";
import {
  CREDIT_PACKAGES,
  SUBSCRIPTION_PLANS,
  type SubscriptionTier,
  formatPrice,
} from "@repo/shared";
import { useMutation } from "@tanstack/react-query";
import { Check } from "@phosphor-icons/react";
import { useState } from "react";
import { useNavigate } from "react-router-dom";

export function PricingPage() {
  const { data: session } = useSession();
  const navigate = useNavigate();
  const [billingInterval, setBillingInterval] = useState<"month" | "year">("month");

  const creditCheckout = useMutation({
    mutationFn: async (packageId: string) => {
      const response = await api.api.checkout.$post({ json: { packageId } });
      const json = await response.json();
      if (!json.success) throw new Error(json.error?.message || "Checkout failed");
      return json.data;
    },
    onSuccess: (data) => {
      window.location.href = data.checkoutUrl;
    },
  });

  const subscriptionCheckout = useMutation({
    mutationFn: async (tier: SubscriptionTier) => {
      const response = await api.api.checkout.subscription.$post({
        json: { tier: tier as "pro" | "max", interval: billingInterval },
      });
      const json = await response.json();
      if (!json.success) throw new Error(json.error?.message || "Checkout failed");
      return json.data;
    },
    onSuccess: (data) => {
      window.location.href = data.checkoutUrl;
    },
  });

  const requireAuth = (cb: () => void) => {
    if (!session) {
      navigate("/login");
      return;
    }
    cb();
  };

  return (
    <div className="container mx-auto py-12 px-4">
      <div className="mb-12 text-center">
        <h1 className="mb-4 text-4xl font-bold">Pricing</h1>
        <p className="text-lg text-muted-foreground">
          Choose a subscription plan or purchase credits
        </p>
      </div>

      <Tabs defaultValue="subscriptions" className="mx-auto max-w-5xl">
        <TabsList className="mx-auto mb-8 grid w-full max-w-md grid-cols-2">
          <TabsTrigger value="subscriptions">Subscriptions</TabsTrigger>
          <TabsTrigger value="credits">Credit Packs</TabsTrigger>
        </TabsList>

        {/* Subscription Plans */}
        <TabsContent value="subscriptions">
          <div className="mb-6 flex justify-center">
            <div className="inline-flex items-center gap-3 rounded-full bg-muted p-1">
              <button
                type="button"
                className={`rounded-full px-4 py-1.5 text-sm font-medium transition-colors ${
                  billingInterval === "month" ? "bg-background shadow-sm" : "text-muted-foreground"
                }`}
                onClick={() => setBillingInterval("month")}
              >
                Monthly
              </button>
              <button
                type="button"
                className={`rounded-full px-4 py-1.5 text-sm font-medium transition-colors ${
                  billingInterval === "year" ? "bg-background shadow-sm" : "text-muted-foreground"
                }`}
                onClick={() => setBillingInterval("year")}
              >
                Yearly
                <span className="ml-1.5 text-xs text-[#22C55E]">Save 17%</span>
              </button>
            </div>
          </div>

          <div className="grid gap-8 md:grid-cols-3">
            {SUBSCRIPTION_PLANS.map((plan) => {
              const isPro = plan.id === "pro";
              const isFree = plan.id === "free";
              const price =
                billingInterval === "year" ? Math.round(plan.yearlyPrice / 12) : plan.monthlyPrice;

              return (
                <Card
                  key={plan.id}
                  className={isPro ? "border-primary shadow-lg relative" : "relative"}
                >
                  {isPro && (
                    <div className="absolute -top-3 left-1/2 -translate-x-1/2">
                      <span className="rounded-full bg-primary px-3 py-1 text-xs font-medium text-primary-foreground">
                        Recommended
                      </span>
                    </div>
                  )}
                  <CardHeader>
                    <CardTitle className="text-2xl">{plan.name}</CardTitle>
                    <CardDescription>{plan.description}</CardDescription>
                  </CardHeader>
                  <CardContent>
                    <div className="mb-6">
                      {isFree ? (
                        <span className="text-4xl font-bold">Free</span>
                      ) : (
                        <>
                          <span className="text-4xl font-bold">
                            {formatPrice(price, plan.currency)}
                          </span>
                          <span className="text-muted-foreground">/mo</span>
                        </>
                      )}
                    </div>
                    <ul className="space-y-2">
                      {plan.features.map((feature) => (
                        <li key={feature} className="flex items-center gap-2">
                          <Check className="h-4 w-4 text-primary flex-shrink-0" />
                          <span className="text-sm">{feature}</span>
                        </li>
                      ))}
                    </ul>
                  </CardContent>
                  <CardFooter>
                    {isFree ? (
                      <Button className="w-full" variant="outline" disabled>
                        Current Plan
                      </Button>
                    ) : (
                      <Button
                        className="w-full"
                        variant={isPro ? "default" : "outline"}
                        disabled={subscriptionCheckout.isPending}
                        onClick={() => requireAuth(() => subscriptionCheckout.mutate(plan.id))}
                      >
                        {subscriptionCheckout.isPending ? "Processing..." : "Subscribe"}
                      </Button>
                    )}
                  </CardFooter>
                </Card>
              );
            })}
          </div>
        </TabsContent>

        {/* Credit Packs */}
        <TabsContent value="credits">
          <div className="grid gap-8 md:grid-cols-3">
            {CREDIT_PACKAGES.map((pkg) => (
              <Card
                key={pkg.id}
                className={pkg.popular ? "border-primary shadow-lg relative" : "relative"}
              >
                {pkg.popular && (
                  <div className="absolute -top-3 left-1/2 -translate-x-1/2">
                    <span className="rounded-full bg-primary px-3 py-1 text-xs font-medium text-primary-foreground">
                      Most Popular
                    </span>
                  </div>
                )}
                <CardHeader>
                  <CardTitle className="text-2xl">{pkg.name}</CardTitle>
                  <CardDescription>{pkg.description}</CardDescription>
                </CardHeader>
                <CardContent>
                  <div className="mb-6">
                    <span className="text-4xl font-bold">
                      {formatPrice(pkg.price, pkg.currency)}
                    </span>
                  </div>
                  <ul className="space-y-2">
                    <li className="flex items-center gap-2">
                      <Check className="h-4 w-4 text-primary" />
                      <span className="text-sm">{pkg.credits.toLocaleString()} credits</span>
                    </li>
                    <li className="flex items-center gap-2">
                      <Check className="h-4 w-4 text-primary" />
                      <span className="text-sm">Never expires</span>
                    </li>
                    <li className="flex items-center gap-2">
                      <Check className="h-4 w-4 text-primary" />
                      <span className="text-sm">Secure payment</span>
                    </li>
                  </ul>
                </CardContent>
                <CardFooter>
                  <Button
                    className="w-full"
                    variant={pkg.popular ? "default" : "outline"}
                    disabled={creditCheckout.isPending}
                    onClick={() => requireAuth(() => creditCheckout.mutate(pkg.id))}
                  >
                    {creditCheckout.isPending ? "Processing..." : "Purchase"}
                  </Button>
                </CardFooter>
              </Card>
            ))}
          </div>
        </TabsContent>
      </Tabs>
    </div>
  );
}
