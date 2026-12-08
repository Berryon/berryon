import { zValidator } from "@hono/zod-validator";
import { calculateTopUpChargeUsd, createCheckoutSchema } from "@repo/shared";
import { and, eq } from "drizzle-orm";
import { Hono } from "hono";
import type Stripe from "stripe";
import { db } from "../db";
import { orders, user } from "../db/schema";
import { env } from "../env";
import { getRequestFrontendOrigin } from "../lib/allowed-origins";
import { getSessionOrMock } from "../lib/mock-session";
import { CHECKOUT_LIMIT, checkRateLimit, getCheckoutRateLimitKey } from "../lib/rate-limit";
import { errors, ok } from "../lib/response";
import { getStripe } from "../lib/stripe";
import { getCheckoutSessionCustomerId } from "../lib/stripe-customer";
import { Sentry } from "../sentry";
import checkoutConfirmRoute from "./checkout-confirm";
import { BALANCE_TOPUP_PACKAGE_ID } from "./stripe-checkout-processing";

function isSafeReturnPath(returnPath: string | undefined): returnPath is string {
  return Boolean(
    returnPath?.startsWith("/") && !returnPath.includes("//") && !/[\\:\s]/.test(returnPath),
  );
}

function appendCheckoutQuery(path: string, query: string): string {
  const hashIndex = path.indexOf("#");
  const pathBeforeHash = hashIndex >= 0 ? path.slice(0, hashIndex) : path;
  const hash = hashIndex >= 0 ? path.slice(hashIndex) : "";
  const separator = pathBeforeHash.includes("?") ? "&" : "?";
  return `${pathBeforeHash}${separator}${query}${hash}`;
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
  const path = isSafeReturnPath(returnPath) ? returnPath : "/app";
  return `${baseUrl}${appendCheckoutQuery(
    path,
    "recharge=success&session_id={CHECKOUT_SESSION_ID}",
  )}`;
}

export function buildCheckoutCancelUrl(frontendUrl: string, returnPath?: string): string {
  const baseUrl = frontendUrl.replace(/\/$/, "");
  const path = isSafeReturnPath(returnPath) ? returnPath : "/app";
  return `${baseUrl}${appendCheckoutQuery(path, "recharge=cancelled")}`;
}

function formatUsd(value: number) {
  return `$${value.toFixed(2)}`;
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
   * Create a Stripe Checkout session for a pay-as-you-go balance top-up.
   * The user pays the amount plus fees; the balance grows by exactly the amount.
   */
  .post("/", zValidator("json", createCheckoutSchema), async (c) => {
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

    const { amountUsd, returnPath } = c.req.valid("json");
    const charge = calculateTopUpChargeUsd(amountUsd);

    try {
      const stripe = getStripe();
      const FRONTEND_URL = getRequestFrontendOrigin(c.req.raw, env);
      if (!FRONTEND_URL) return errors.forbidden(c, "Untrusted return origin");
      const [userData] = await db
        .select({ stripeCustomerId: user.stripeCustomerId })
        .from(user)
        .where(eq(user.id, session.user.id));

      const checkoutSession = await createCheckoutSessionWithCustomerFallback(stripe, {
        userId: session.user.id,
        stripeCustomerId: userData?.stripeCustomerId,
        buildParams: (stripeCustomerId) => ({
          line_items: [
            {
              price_data: {
                currency: "usd",
                product_data: {
                  name: "Berryon balance top-up",
                  description: [
                    `${formatUsd(charge.balanceUsd)} balance`,
                    `${formatUsd(charge.platformFeeUsd)} fee`,
                    `${formatUsd(charge.fixedFeeUsd)} processing`,
                  ].join(" + "),
                },
                unit_amount: charge.totalChargeCents,
              },
              quantity: 1,
            },
          ],
          mode: "payment",
          success_url: buildCheckoutSuccessUrl(FRONTEND_URL, returnPath),
          cancel_url: buildCheckoutCancelUrl(FRONTEND_URL, returnPath),
          customer: stripeCustomerId,
          customer_creation: stripeCustomerId ? undefined : "always",
          client_reference_id: session.user.id,
          metadata: {
            userId: session.user.id,
            packageId: BALANCE_TOPUP_PACKAGE_ID,
            balanceMicroUsd: String(charge.balanceMicroUsd),
          },
        }),
      });

      if (!checkoutSession.url) {
        return errors.internal(c, "Failed to create checkout session");
      }

      await db.insert(orders).values({
        userId: session.user.id,
        packageId: BALANCE_TOPUP_PACKAGE_ID,
        amount: checkoutSession.amount_total ?? charge.totalChargeCents,
        currency: checkoutSession.currency ?? "usd",
        balanceMicroUsdGranted: charge.balanceMicroUsd,
        status: "pending",
        stripeSessionId: checkoutSession.id,
      });

      return ok(c, {
        checkoutUrl: checkoutSession.url,
        sessionId: checkoutSession.id,
      });
    } catch (error) {
      console.error("Stripe checkout error:", error);
      Sentry.captureException(error, { tags: { payment_action: "create_topup_checkout" } });
      return errors.internal(c, "Failed to create checkout session");
    }
  })

  .route("/confirm", checkoutConfirmRoute)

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
      const FRONTEND_URL = getRequestFrontendOrigin(c.req.raw, env);
      if (!FRONTEND_URL) return errors.forbidden(c, "Untrusted return origin");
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
        return_url: `${FRONTEND_URL.replace(/\/$/, "")}/app?tab=billing`,
      });

      return ok(c, { portalUrl: portalSession.url });
    } catch (error) {
      console.error("Stripe portal error:", error);
      Sentry.captureException(error, { tags: { payment_action: "create_billing_portal" } });
      return errors.internal(c, "Failed to create billing portal session");
    }
  });

export default checkoutRoute;
