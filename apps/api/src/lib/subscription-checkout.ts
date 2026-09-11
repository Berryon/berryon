import { eq } from "drizzle-orm";
import type Stripe from "stripe";
import { db } from "../db";
import { user } from "../db/schema";
import { ensureSubscriptionAllowance } from "./credits-service";

const stripeRequestOptions = { timeout: 10_000, maxNetworkRetries: 0 };

function hasSubscription(account: typeof user.$inferSelect) {
  return account.stripeSubscriptionId && account.subscriptionStatus !== "canceled";
}

/** Serialize checkouts per account and reuse Stripe's existing customer and open session. */
// ponytail: low-volume Stripe calls hold the user lock; use a dedicated checkout lock if contention grows.
export async function getOrCreateSubscriptionCheckout(
  stripe: Stripe,
  userId: string,
  params: Stripe.Checkout.SessionCreateParams,
): Promise<Stripe.Checkout.Session | null> {
  // Persist the customer before creating a checkout, so a failed checkout/DB transaction
  // can be recovered by listing the same customer's sessions on the next request.
  const customerId = await db.transaction(async (tx) => {
    const [account] = await tx.select().from(user).where(eq(user.id, userId)).for("update");
    if (!account) throw new Error("User not found");
    if (hasSubscription(account)) {
      const current = await stripe.subscriptions.retrieve(
        account.stripeSubscriptionId!,
        {},
        stripeRequestOptions,
      );
      if (current.status !== "canceled" && current.status !== "incomplete_expired") return null;
      await tx
        .update(user)
        .set({ subscriptionStatus: "canceled", updatedAt: new Date() })
        .where(eq(user.id, userId));
      await ensureSubscriptionAllowance(tx, userId);
    }
    if (account.stripeCustomerId) {
      try {
        const customer = await stripe.customers.retrieve(
          account.stripeCustomerId,
          {},
          stripeRequestOptions,
        );
        if (!customer.deleted) return customer.id;
      } catch (error) {
        if (!(error instanceof Error) || !("code" in error) || error.code !== "resource_missing")
          throw error;
      }
    }
    const customer = await stripe.customers.create(
      { metadata: { userId } },
      {
        ...stripeRequestOptions,
        idempotencyKey: `subscription-customer:${userId}:${account.stripeCustomerId ?? "initial"}`,
      },
    );
    await tx
      .update(user)
      .set({ stripeCustomerId: customer.id, updatedAt: new Date() })
      .where(eq(user.id, userId));
    return customer.id;
  });
  if (!customerId) return null;

  return db.transaction(async (tx) => {
    const [account] = await tx.select().from(user).where(eq(user.id, userId)).for("update");
    if (!account || hasSubscription(account)) return null;
    // Also cover payment completion before its webhook updates our local account.
    for await (const subscription of stripe.subscriptions.list(
      { customer: customerId, status: "all", limit: 100 },
      stripeRequestOptions,
    )) {
      if (subscription.status !== "canceled" && subscription.status !== "incomplete_expired")
        return null;
    }
    let reusable: Stripe.Checkout.Session | undefined;
    for await (const session of stripe.checkout.sessions.list(
      { customer: customerId, status: "open", limit: 100 },
      stripeRequestOptions,
    )) {
      if (session.mode !== "subscription" || session.metadata?.userId !== userId) continue;
      if (
        !reusable &&
        session.url &&
        session.metadata.planTier === params.metadata?.planTier &&
        session.metadata.billingInterval === params.metadata?.billingInterval &&
        session.success_url === params.success_url &&
        session.cancel_url === params.cancel_url
      ) {
        reusable = session;
      } else {
        // Expire old links before changing plan or return URL (including the site's domain).
        await stripe.checkout.sessions.expire(session.id, {}, stripeRequestOptions);
      }
    }
    return (
      reusable ??
      stripe.checkout.sessions.create({ ...params, customer: customerId }, stripeRequestOptions)
    );
  });
}
