import { zValidator } from "@hono/zod-validator";
import {
  BERRYON_EARLY_BIRD_DISCOUNT_PERCENT,
  type SubscriptionStatus,
  createCheckoutSchema,
  createSubscriptionCheckoutSchema,
  getCreditPackage,
} from "@repo/shared";
import { and, eq } from "drizzle-orm";
import { Hono } from "hono";
import type Stripe from "stripe";
import { db } from "../db";
import { orders, user } from "../db/schema";
import { env } from "../env";
import { getSessionOrMock } from "../lib/mock-session";
import { CHECKOUT_LIMIT, checkRateLimit, getCheckoutRateLimitKey } from "../lib/rate-limit";
import { err, errors, ok } from "../lib/response";
import { getStripe } from "../lib/stripe";
import { getCheckoutSessionCustomerId } from "../lib/stripe-customer";
import { getStripePriceId } from "../lib/stripe-prices";
import { getStripeSubscriptionPriceId } from "../lib/stripe-subscription-prices";
import subscriptionCheckoutConfirmRoute from "./checkout-subscription-confirm";

function isSafeReturnPath(returnPath: string | undefined): returnPath is string {
  return Boolean(
    returnPath?.startsWith("/") && !returnPath.includes("//") && !returnPath.includes(":"),
  );
}

function appendCheckoutQuery(path: string, query: string): string {
  const hashIndex = path.indexOf("#");
  const pathBeforeHash = hashIndex >= 0 ? path.slice(0, hashIndex) : path;
  const hash = hashIndex >= 0 ? path.slice(hashIndex) : "";
  const separator = pathBeforeHash.includes("?") ? "&" : "?";
  return `${pathBeforeHash}${separator}${query}${hash}`;
}

function configuredStripeValue(value: string | undefined): string | undefined {
  if (!value || value === "undefined" || value === "null") return undefined;
  return value;
}

function getEarlyBirdCouponId(): string | undefined {
  return (
    configuredStripeValue(process.env.STRIPE_EARLY_BIRD_COUPON_ID) ??
    configuredStripeValue(process.env.STRIPE_SUBSCRIPTION_EARLY_BIRD_COUPON_ID)
  );
}

function hasManagedSubscription(input: {
  subscriptionStatus: SubscriptionStatus;
  stripeSubscriptionId: string | null;
}) {
  if (!input.stripeSubscriptionId) return false;
  return input.subscriptionStatus !== "canceled";
}

function isMissingStripeCustomerError(error: unknown): boolean {
  if (!error || typeof error !== "object") return false;
  const stripeError = error as { type?: string; code?: string; param?: string };
  return (
    stripeError.type === "StripeInvalidRequestError" &&
    stripeError.code === "resource_missing" &&
    stripeError.param === "customer"
  );
}

async function createCheckoutSessionWithCustomerFallback(
  stripe: Stripe,
  input: {
    userId: string;
    stripeCustomerId: string | null | undefined;
    buildParams: (stripeCustomerId: string | undefined) => Stripe.Checkout.SessionCreateParams;
  },
): Promise<Stripe.Checkout.Session> {
  const stripeCustomerId = input.stripeCustomerId ?? undefined;

  try {
    return await stripe.checkout.sessions.create(input.buildParams(stripeCustomerId));
  } catch (error) {
    if (!stripeCustomerId || !isMissingStripeCustomerError(error)) {
      throw error;
    }

    console.warn(`Clearing stale Stripe customer ${stripeCustomerId} for user ${input.userId}`);
    await db
      .update(user)
      .set({ stripeCustomerId: null, updatedAt: new Date() })
      .where(and(eq(user.id, input.userId), eq(user.stripeCustomerId, stripeCustomerId)));

    return stripe.checkout.sessions.create(input.buildParams(undefined));
  }
}

export function buildCheckoutSuccessUrl(frontendUrl: string, returnPath?: string): string {
  const baseUrl = frontendUrl.replace(/\/$/, "");
  const path = isSafeReturnPath(returnPath) ? returnPath : "/";
  return `${baseUrl}${appendCheckoutQuery(
    path,
    "recharge=success&session_id={CHECKOUT_SESSION_ID}",
  )}`;
}

export function buildCheckoutCancelUrl(frontendUrl: string, returnPath?: string): string {
  const baseUrl = frontendUrl.replace(/\/$/, "");
  const path = isSafeReturnPath(returnPath) ? returnPath : "/";
  return `${baseUrl}${appendCheckoutQuery(path, "recharge=cancelled")}`;
}

export function buildSubscriptionCheckoutSuccessUrl(
  frontendUrl: string,
  returnPath?: string,
): string {
  const baseUrl = frontendUrl.replace(/\/$/, "");
  const path = isSafeReturnPath(returnPath) ? returnPath : "/";
  return `${baseUrl}${appendCheckoutQuery(
    path,
    "subscription=success&session_id={CHECKOUT_SESSION_ID}",
  )}`;
}

export function buildSubscriptionCheckoutCancelUrl(
  frontendUrl: string,
  returnPath?: string,
): string {
  const baseUrl = frontendUrl.replace(/\/$/, "");
  const path = isSafeReturnPath(returnPath) ? returnPath : "/";
  return `${baseUrl}${appendCheckoutQuery(path, "subscription=cancelled")}`;
}

async function resolveStripeCustomerIdForPortal(
  userId: string,
  currentCustomerId: string | null | undefined,
  stripe: Stripe,
): Promise<string | null> {
  if (currentCustomerId) {
    return currentCustomerId;
  }

  const latestCompletedOrder = await db.query.orders.findFirst({
    where: and(eq(orders.userId, userId), eq(orders.status, "completed")),
    orderBy: (orders, { desc }) => [desc(orders.createdAt)],
  });
  if (!latestCompletedOrder) {
    return null;
  }

  const checkoutSession = await stripe.checkout.sessions.retrieve(
    latestCompletedOrder.stripeSessionId,
  );
  const customerId = getCheckoutSessionCustomerId(checkoutSession);
  if (!customerId) {
    return null;
  }

  await db
    .update(user)
    .set({ stripeCustomerId: customerId, updatedAt: new Date() })
    .where(eq(user.id, userId));

  return customerId;
}

const checkoutRoute = new Hono()
  /**
   * POST /checkout
   * Create a Stripe Checkout session for purchasing credits (one-time)
   */
  .post("/", zValidator("json", createCheckoutSchema), async (c) => {
    // Beta mode: disable purchases
    if (process.env.BETA_MODE === "true") {
      return errors.badRequest(c, "Purchases are disabled during beta. Enjoy your free credits!");
    }

    if (!process.env.STRIPE_SECRET_KEY) {
      return errors.serviceUnavailable(
        c,
        "Stripe is not configured. Please set STRIPE_SECRET_KEY environment variable.",
      );
    }

    const session = await getSessionOrMock(c);
    if (!session) {
      return errors.unauthorized(c);
    }

    // Cap per-user checkout session creation to deter abuse of Stripe's
    // free-tier session API and to throttle card testing via our endpoint.
    const limit = checkRateLimit(getCheckoutRateLimitKey(session.user.id), CHECKOUT_LIMIT);
    if (limit.limited) {
      c.header("Retry-After", Math.ceil(limit.resetMs / 1000).toString());
      return errors.tooManyRequests(c);
    }

    const { packageId, returnPath } = c.req.valid("json");

    const creditPackage = getCreditPackage(packageId);
    if (!creditPackage) {
      return errors.badRequest(c, "Invalid package ID");
    }
    const earlyBirdCouponId = getEarlyBirdCouponId();
    if (!earlyBirdCouponId) {
      return errors.serviceUnavailable(c, "Stripe early bird coupon is not configured.");
    }

    try {
      const stripe = getStripe();
      const FRONTEND_URL = env.FRONTEND_URL;
      const [userData] = await db
        .select({ stripeCustomerId: user.stripeCustomerId })
        .from(user)
        .where(eq(user.id, session.user.id));

      // Prefer a pre-created Stripe Price (linked to a persistent Product on
      // the dashboard) when STRIPE_PRICE_* env vars are configured. Falls
      // back to dynamic `price_data` so local dev works without setup.
      const priceId = getStripePriceId(creditPackage.id);
      const lineItem = priceId
        ? { price: priceId, quantity: 1 }
        : {
            price_data: {
              currency: creditPackage.currency,
              product_data: {
                name: creditPackage.name,
                description: `${creditPackage.credits} credits`,
              },
              unit_amount: creditPackage.listPrice,
            },
            quantity: 1,
          };

      const checkoutSession = await createCheckoutSessionWithCustomerFallback(stripe, {
        userId: session.user.id,
        stripeCustomerId: userData?.stripeCustomerId,
        buildParams: (stripeCustomerId) => ({
          line_items: [lineItem],
          mode: "payment",
          success_url: buildCheckoutSuccessUrl(FRONTEND_URL, returnPath),
          cancel_url: buildCheckoutCancelUrl(FRONTEND_URL, returnPath),
          customer: stripeCustomerId,
          customer_creation: stripeCustomerId ? undefined : "always",
          discounts: [{ coupon: earlyBirdCouponId }],
          client_reference_id: session.user.id,
          metadata: {
            userId: session.user.id,
            packageId: creditPackage.id,
            credits: creditPackage.credits.toString(),
            earlyBirdDiscountPercent: String(BERRYON_EARLY_BIRD_DISCOUNT_PERCENT),
          },
        }),
      });

      if (!checkoutSession.url) {
        return errors.internal(c, "Failed to create checkout session");
      }

      await db.insert(orders).values({
        userId: session.user.id,
        packageId: creditPackage.id,
        amount: checkoutSession.amount_total ?? creditPackage.price,
        currency: checkoutSession.currency ?? creditPackage.currency,
        credits: creditPackage.credits,
        status: "pending",
        stripeSessionId: checkoutSession.id,
      });

      return ok(c, {
        checkoutUrl: checkoutSession.url,
        sessionId: checkoutSession.id,
      });
    } catch (error) {
      console.error("Stripe checkout error:", error);
      return errors.internal(c, "Failed to create checkout session");
    }
  })

  /**
   * POST /checkout/subscription
   * Create a Stripe Checkout session for a plan subscription.
   */
  .post("/subscription", zValidator("json", createSubscriptionCheckoutSchema), async (c) => {
    if (!process.env.STRIPE_SECRET_KEY) {
      return errors.serviceUnavailable(c, "Stripe is not configured.");
    }

    const session = await getSessionOrMock(c);
    if (!session) {
      return errors.unauthorized(c);
    }

    const limit = checkRateLimit(getCheckoutRateLimitKey(session.user.id), CHECKOUT_LIMIT);
    if (limit.limited) {
      c.header("Retry-After", Math.ceil(limit.resetMs / 1000).toString());
      return errors.tooManyRequests(c);
    }

    const { tier, interval, returnPath } = c.req.valid("json");
    const priceId = getStripeSubscriptionPriceId(tier, interval);
    if (!priceId) {
      return errors.serviceUnavailable(
        c,
        `Stripe price is not configured for ${tier} ${interval}.`,
      );
    }
    const earlyBirdCouponId = getEarlyBirdCouponId();
    if (!earlyBirdCouponId) {
      return errors.serviceUnavailable(c, "Stripe early bird coupon is not configured.");
    }

    try {
      const stripe = getStripe();
      const FRONTEND_URL = env.FRONTEND_URL;
      const [userData] = await db
        .select({
          stripeCustomerId: user.stripeCustomerId,
          stripeSubscriptionId: user.stripeSubscriptionId,
          subscriptionStatus: user.subscriptionStatus,
        })
        .from(user)
        .where(eq(user.id, session.user.id));

      if (
        userData &&
        hasManagedSubscription({
          subscriptionStatus: userData.subscriptionStatus,
          stripeSubscriptionId: userData.stripeSubscriptionId,
        })
      ) {
        return err(
          c,
          409,
          "You already have a subscription. Manage it from billing settings.",
          "SUBSCRIPTION_ALREADY_EXISTS",
        );
      }

      const checkoutSession = await createCheckoutSessionWithCustomerFallback(stripe, {
        userId: session.user.id,
        stripeCustomerId: userData?.stripeCustomerId,
        buildParams: (stripeCustomerId) => ({
          line_items: [{ price: priceId, quantity: 1 }],
          mode: "subscription",
          success_url: buildSubscriptionCheckoutSuccessUrl(FRONTEND_URL, returnPath),
          cancel_url: buildSubscriptionCheckoutCancelUrl(FRONTEND_URL, returnPath),
          customer: stripeCustomerId,
          discounts: [{ coupon: earlyBirdCouponId }],
          client_reference_id: session.user.id,
          metadata: {
            userId: session.user.id,
            planTier: tier,
            billingInterval: interval,
            earlyBirdDiscountPercent: String(BERRYON_EARLY_BIRD_DISCOUNT_PERCENT),
          },
          subscription_data: {
            metadata: {
              userId: session.user.id,
              planTier: tier,
              billingInterval: interval,
              earlyBirdDiscountPercent: String(BERRYON_EARLY_BIRD_DISCOUNT_PERCENT),
            },
          },
        }),
      });

      if (!checkoutSession.url) {
        return errors.internal(c, "Failed to create subscription checkout session");
      }

      return ok(c, {
        checkoutUrl: checkoutSession.url,
        sessionId: checkoutSession.id,
      });
    } catch (error) {
      console.error("Stripe subscription checkout error:", error);
      return errors.internal(c, "Failed to create subscription checkout session");
    }
  })

  .route("/subscription/confirm", subscriptionCheckoutConfirmRoute)

  /**
   * POST /checkout/manage
   * Open Stripe Customer Portal for invoices and payment history
   */
  .post("/manage", async (c) => {
    if (!process.env.STRIPE_SECRET_KEY) {
      return errors.serviceUnavailable(c, "Stripe is not configured.");
    }

    const session = await getSessionOrMock(c);
    if (!session) {
      return errors.unauthorized(c);
    }

    const [userData] = await db
      .select({ stripeCustomerId: user.stripeCustomerId })
      .from(user)
      .where(eq(user.id, session.user.id));

    try {
      const stripe = getStripe();
      const FRONTEND_URL = env.FRONTEND_URL;
      const stripeCustomerId = await resolveStripeCustomerIdForPortal(
        session.user.id,
        userData?.stripeCustomerId,
        stripe,
      );
      if (!stripeCustomerId) {
        return errors.badRequest(c, "No billing account found. Please make a purchase first.");
      }

      const portalSession = await stripe.billingPortal.sessions.create({
        customer: stripeCustomerId,
        return_url: `${FRONTEND_URL.replace(/\/$/, "")}/?tab=billing`,
      });

      return ok(c, { portalUrl: portalSession.url });
    } catch (error) {
      console.error("Stripe portal error:", error);
      return errors.internal(c, "Failed to create billing portal session");
    }
  });

export default checkoutRoute;
