import { zValidator } from "@hono/zod-validator";
import {
  createCheckoutSchema,
  createSubscriptionCheckoutSchema,
  getCreditPackage,
  getSubscriptionPlan,
} from "@repo/shared";
import { eq } from "drizzle-orm";
import { Hono } from "hono";
import { db } from "../db";
import { user } from "../db/schema";
import { getSessionOrMock } from "../lib/mock-session";
import { errors, ok } from "../lib/response";
import { getStripe } from "../lib/stripe";

/**
 * Get or create a Stripe customer ID for a user.
 */
async function getOrCreateStripeCustomer(userId: string, email: string): Promise<string> {
  const [userData] = await db
    .select({ stripeCustomerId: user.stripeCustomerId })
    .from(user)
    .where(eq(user.id, userId));

  if (userData?.stripeCustomerId) {
    return userData.stripeCustomerId;
  }

  const stripe = getStripe();
  const customer = await stripe.customers.create({
    email,
    metadata: { userId },
  });

  await db
    .update(user)
    .set({ stripeCustomerId: customer.id, updatedAt: new Date() })
    .where(eq(user.id, userId));

  return customer.id;
}

const checkoutRoute = new Hono()
  /**
   * POST /checkout
   * Create a Stripe Checkout session for purchasing credits (one-time)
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

    const { packageId } = c.req.valid("json");

    const creditPackage = getCreditPackage(packageId);
    if (!creditPackage) {
      return errors.badRequest(c, "Invalid package ID");
    }

    try {
      const stripe = getStripe();
      const FRONTEND_URL = process.env.FRONTEND_URL || "http://localhost:5173";

      const checkoutSession = await stripe.checkout.sessions.create({
        payment_method_types: ["card"],
        line_items: [
          {
            price_data: {
              currency: creditPackage.currency,
              product_data: {
                name: creditPackage.name,
                description: `${creditPackage.credits} credits`,
              },
              unit_amount: creditPackage.price,
            },
            quantity: 1,
          },
        ],
        mode: "payment",
        success_url: `${FRONTEND_URL.replace(/\/$/, "")}/settings?tab=billing&success=true`,
        cancel_url: `${FRONTEND_URL.replace(/\/$/, "")}/pricing?canceled=true`,
        client_reference_id: session.user.id,
        metadata: {
          userId: session.user.id,
          packageId: creditPackage.id,
          credits: creditPackage.credits.toString(),
        },
      });

      if (!checkoutSession.url) {
        return errors.internal(c, "Failed to create checkout session");
      }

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
   * Create a Stripe Checkout session for a subscription plan
   */
  .post("/subscription", zValidator("json", createSubscriptionCheckoutSchema), async (c) => {
    if (!process.env.STRIPE_SECRET_KEY) {
      return errors.serviceUnavailable(c, "Stripe is not configured.");
    }

    const session = await getSessionOrMock(c);
    if (!session) {
      return errors.unauthorized(c);
    }

    const { tier, interval } = c.req.valid("json");

    const plan = getSubscriptionPlan(tier);
    if (!plan) {
      return errors.badRequest(c, "Invalid subscription tier");
    }

    try {
      const stripe = getStripe();
      const FRONTEND_URL = process.env.FRONTEND_URL || "http://localhost:5173";

      const customerId = await getOrCreateStripeCustomer(session.user.id, session.user.email);

      const unitAmount =
        interval === "year" ? Math.round(plan.yearlyPrice / 12) : plan.monthlyPrice;

      const checkoutSession = await stripe.checkout.sessions.create({
        customer: customerId,
        payment_method_types: ["card"],
        line_items: [
          {
            price_data: {
              currency: plan.currency,
              product_data: {
                name: `${plan.name} Plan`,
                description: plan.description,
              },
              unit_amount: unitAmount,
              recurring: { interval },
            },
            quantity: 1,
          },
        ],
        mode: "subscription",
        success_url: `${FRONTEND_URL.replace(/\/$/, "")}/settings?tab=billing&success=true`,
        cancel_url: `${FRONTEND_URL.replace(/\/$/, "")}/pricing?canceled=true`,
        metadata: {
          userId: session.user.id,
          tier,
          interval,
        },
        subscription_data: {
          metadata: {
            userId: session.user.id,
            tier,
          },
        },
      });

      if (!checkoutSession.url) {
        return errors.internal(c, "Failed to create checkout session");
      }

      return ok(c, {
        checkoutUrl: checkoutSession.url,
        sessionId: checkoutSession.id,
      });
    } catch (error) {
      console.error("Stripe subscription checkout error:", error);
      return errors.internal(c, "Failed to create subscription checkout");
    }
  })

  /**
   * POST /checkout/manage
   * Open Stripe Customer Portal for managing subscriptions and billing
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

    if (!userData?.stripeCustomerId) {
      return errors.badRequest(c, "No billing account found. Please make a purchase first.");
    }

    try {
      const stripe = getStripe();
      const FRONTEND_URL = process.env.FRONTEND_URL || "http://localhost:5173";

      const portalSession = await stripe.billingPortal.sessions.create({
        customer: userData.stripeCustomerId,
        return_url: `${FRONTEND_URL.replace(/\/$/, "")}/settings?tab=billing`,
      });

      return ok(c, { portalUrl: portalSession.url });
    } catch (error) {
      console.error("Stripe portal error:", error);
      return errors.internal(c, "Failed to create billing portal session");
    }
  });

export default checkoutRoute;
