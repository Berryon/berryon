import { zValidator } from "@hono/zod-validator";
import { confirmSubscriptionCheckoutSchema } from "@repo/shared";
import { eq } from "drizzle-orm";
import { Hono } from "hono";
import { db } from "../db";
import { orders } from "../db/schema";
import { getSessionOrMock } from "../lib/mock-session";
import { err, errors, ok } from "../lib/response";
import { getStripe } from "../lib/stripe";
import { Sentry } from "../sentry";
import {
  processPaidCheckoutSession,
  processPaidSubscriptionEntitlement,
} from "./stripe-webhook-processing";

const checkoutConfirmRoute = new Hono().post(
  "/",
  zValidator("json", confirmSubscriptionCheckoutSchema),
  async (c) => {
    const session = await getSessionOrMock(c);
    if (!session) return errors.unauthorized(c);
    if (!process.env.STRIPE_SECRET_KEY)
      return errors.serviceUnavailable(c, "Stripe is not configured.");
    try {
      const stripe = getStripe();
      const checkout = await stripe.checkout.sessions.retrieve(c.req.valid("json").sessionId);
      if ((checkout.metadata?.userId ?? checkout.client_reference_id) !== session.user.id) {
        return errors.forbidden(c, "Checkout session belongs to another user.");
      }
      if (checkout.status !== "complete") {
        return err(c, 409, "Checkout session is not complete yet.", "CHECKOUT_NOT_COMPLETE");
      }
      let transactionId = checkout.id;
      let kind: "credits" | "subscription";
      if (checkout.mode === "payment") {
        const result = await processPaidCheckoutSession(checkout);
        if (result.status === "skipped")
          return err(c, 409, "Payment is not fulfilled yet.", "CHECKOUT_NOT_COMPLETE");
        const order = await db.query.orders.findFirst({
          where: eq(orders.stripeSessionId, checkout.id),
        });
        if (!order || order.status !== "completed" || order.userId !== session.user.id) {
          return err(c, 409, "Payment is not fulfilled yet.", "CHECKOUT_NOT_COMPLETE");
        }
        transactionId = order.id;
        kind = "credits";
      } else if (checkout.mode === "subscription") {
        if (
          checkout.payment_status !== "paid" &&
          checkout.payment_status !== "no_payment_required"
        ) {
          return err(c, 409, "Payment is not complete yet.", "CHECKOUT_NOT_COMPLETE");
        }
        const subscriptionId =
          typeof checkout.subscription === "string"
            ? checkout.subscription
            : checkout.subscription?.id;
        if (!subscriptionId)
          return err(c, 409, "Subscription is not ready yet.", "CHECKOUT_NOT_COMPLETE");
        const subscription = await stripe.subscriptions.retrieve(subscriptionId);
        if (subscription.metadata?.userId !== session.user.id) return errors.forbidden(c);
        const result = await processPaidSubscriptionEntitlement(subscription, undefined, stripe);
        if (result.status !== "granted")
          return err(c, 409, "Subscription is not active yet.", "CHECKOUT_NOT_COMPLETE");
        kind = "subscription";
      } else {
        return errors.badRequest(c, "Unsupported checkout mode.");
      }
      return ok(c, {
        confirmed: true,
        transactionId,
        kind,
        amount: checkout.amount_total,
        currency: checkout.currency,
      });
    } catch (error) {
      console.error("Stripe checkout confirmation error:", error);
      Sentry.captureException(error, { tags: { payment_action: "confirm_checkout" } });
      return errors.internal(c, "Failed to confirm checkout session");
    }
  },
);
export default checkoutConfirmRoute;
