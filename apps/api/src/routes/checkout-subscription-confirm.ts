import { zValidator } from "@hono/zod-validator";
import { confirmSubscriptionCheckoutSchema } from "@repo/shared";
import { Hono } from "hono";
import type Stripe from "stripe";
import { getSessionOrMock } from "../lib/mock-session";
import { err, errors, ok } from "../lib/response";
import { getStripe } from "../lib/stripe";
import { Sentry } from "../sentry";
import {
  processPaidSubscriptionEntitlement,
  processSubscriptionCheckoutSession,
} from "./stripe-webhook-processing";

function getStripeObjectId(value: string | { id?: string } | null | undefined) {
  if (!value) return null;
  return typeof value === "string" ? value : (value.id ?? null);
}

function isCompletedSubscriptionCheckoutSession(checkoutSession: Stripe.Checkout.Session) {
  const isComplete = checkoutSession.status === "complete";
  const hasPaid = checkoutSession.payment_status === "paid";
  const hasNoPaymentRequired = checkoutSession.payment_status === "no_payment_required";
  return isComplete && (hasPaid || hasNoPaymentRequired);
}

function checkoutSessionBelongsToUser(checkoutSession: Stripe.Checkout.Session, userId: string) {
  const metadataUserId = checkoutSession.metadata?.userId;
  const referenceUserId = checkoutSession.client_reference_id;
  if (metadataUserId) return metadataUserId === userId;
  return referenceUserId === userId;
}

async function retrieveSubscriptionForCheckout(
  stripe: Stripe,
  checkoutSession: Stripe.Checkout.Session,
): Promise<Stripe.Subscription | null> {
  const subscriptionReference = checkoutSession.subscription as Stripe.Subscription | string | null;
  const subscriptionId = getStripeObjectId(subscriptionReference);
  if (!subscriptionId) return null;
  if (typeof subscriptionReference === "object") return subscriptionReference;
  return stripe.subscriptions.retrieve(subscriptionId);
}

const subscriptionCheckoutConfirmRoute = new Hono().post(
  "/",
  zValidator("json", confirmSubscriptionCheckoutSchema),
  async (c) => {
    if (!process.env.STRIPE_SECRET_KEY) {
      return errors.serviceUnavailable(c, "Stripe is not configured.");
    }

    const session = await getSessionOrMock(c);
    if (!session) {
      return errors.unauthorized(c);
    }

    const { sessionId } = c.req.valid("json");

    try {
      const stripe = getStripe();
      const checkoutSession = await stripe.checkout.sessions.retrieve(sessionId, {
        expand: ["subscription"],
      });

      if (checkoutSession.mode !== "subscription") {
        return errors.badRequest(c, "Checkout session is not a subscription checkout.");
      }
      if (!checkoutSessionBelongsToUser(checkoutSession, session.user.id)) {
        return errors.forbidden(c, "Checkout session belongs to another user.");
      }
      if (!isCompletedSubscriptionCheckoutSession(checkoutSession)) {
        return err(c, 409, "Checkout session is not complete yet.", "CHECKOUT_NOT_COMPLETE");
      }

      const subscription = await retrieveSubscriptionForCheckout(stripe, checkoutSession);
      if (!subscription) {
        return err(c, 409, "Checkout session has no subscription yet.", "CHECKOUT_NOT_COMPLETE");
      }

      if (subscription.metadata?.userId !== session.user.id) return errors.forbidden(c);
      const entitlementResult = await processPaidSubscriptionEntitlement(
        subscription,
        undefined,
        stripe,
      );
      if (entitlementResult.status !== "granted")
        return err(c, 409, "Subscription is not active yet.", "CHECKOUT_NOT_COMPLETE");
      const checkoutResult = await processSubscriptionCheckoutSession(checkoutSession);

      return ok(c, {
        checkoutStatus: checkoutResult.status,
        entitlementStatus: entitlementResult.status,
        userId: entitlementResult.userId,
        stripeSubscriptionId: entitlementResult.stripeSubscriptionId,
      });
    } catch (error) {
      console.error("Stripe subscription confirmation error:", error);
      Sentry.captureException(error, { tags: { payment_action: "confirm_subscription_checkout" } });
      return errors.internal(c, "Failed to confirm subscription checkout session");
    }
  },
);

export default subscriptionCheckoutConfirmRoute;
