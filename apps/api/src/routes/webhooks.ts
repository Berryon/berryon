import { type Context, Hono } from "hono";
import type Stripe from "stripe";
import { errors, ok } from "../lib/response";
import { getStripe } from "../lib/stripe";
import { Sentry } from "../sentry";
import type { StripeSubscriptionRetriever } from "./stripe-invoice-subscriptions";
import {
  markStripeWebhookEventFailed,
  markStripeWebhookEventProcessed,
  reserveStripeWebhookEvent,
} from "./stripe-webhook-events";
import {
  processPaidCheckoutSession,
  processPaidSubscriptionInvoice,
  processStripeSubscription,
  processSubscriptionCheckoutSession,
  processSubscriptionPaymentProblem,
} from "./stripe-webhook-processing";

export {
  processPaidCheckoutSession,
  processPaidSubscriptionInvoice,
  processStripeSubscription,
  processSubscriptionCheckoutSession,
  processSubscriptionPaymentProblem,
} from "./stripe-webhook-processing";

type WebhookEventProcessResult =
  | { status: "processed"; stripeEventId: string }
  | { status: "already_processed"; stripeEventId: string }
  | { status: "already_processing"; stripeEventId: string }
  | { status: "ignored"; reason: string; stripeEventId: string };

async function processReservedStripeWebhookEvent(
  event: Stripe.Event,
  handler: () => Promise<void>,
): Promise<WebhookEventProcessResult> {
  const reservation = await reserveStripeWebhookEvent(event);
  if (reservation === "already_processed") {
    return { status: "already_processed", stripeEventId: event.id };
  }
  if (reservation === "already_processing") {
    return { status: "already_processing", stripeEventId: event.id };
  }

  try {
    await handler();
    await markStripeWebhookEventProcessed(event.id);
    return { status: "processed", stripeEventId: event.id };
  } catch (error) {
    await markStripeWebhookEventFailed(event.id, error);
    throw error;
  }
}

function paymentNotificationContext(event: Stripe.Event) {
  return {
    stripeEventId: event.id,
    livemode: event.livemode,
    occurredAt: new Date(event.created * 1000),
  };
}

function subscriptionNotificationContext(
  event: Stripe.Event & {
    type:
      | "customer.subscription.created"
      | "customer.subscription.updated"
      | "customer.subscription.deleted";
  },
) {
  return {
    ...paymentNotificationContext(event),
    eventType: event.type,
    previousAttributes: event.data.previous_attributes as Partial<Stripe.Subscription> | undefined,
  };
}

export async function processStripeWebhookEvent(
  event: Stripe.Event,
  stripe?: StripeSubscriptionRetriever,
): Promise<WebhookEventProcessResult> {
  return processReservedStripeWebhookEvent(event, async () => {
    switch (event.type) {
      case "checkout.session.completed":
      case "checkout.session.async_payment_succeeded":
        await processPaidCheckoutSession(
          event.data.object as Stripe.Checkout.Session,
          paymentNotificationContext(event),
        );
        await processSubscriptionCheckoutSession(event.data.object as Stripe.Checkout.Session);
        break;
      case "invoice.paid":
        await processPaidSubscriptionInvoice(
          event.data.object as Stripe.Invoice,
          stripe ?? getStripe(),
          paymentNotificationContext(event),
        );
        break;
      case "invoice.payment_failed":
      case "invoice.payment_action_required":
        await processSubscriptionPaymentProblem(
          event.data.object as Stripe.Invoice,
          stripe ?? getStripe(),
          paymentNotificationContext(event),
        );
        break;
      case "customer.subscription.created":
      case "customer.subscription.updated":
      case "customer.subscription.deleted":
        await processStripeSubscription(
          event.data.object as Stripe.Subscription,
          subscriptionNotificationContext(event),
          stripe ?? getStripe(),
        );
        break;
      default:
        break;
    }
  });
}

export async function processStripeCreditWebhookEvent(
  event: Stripe.Event,
): Promise<WebhookEventProcessResult> {
  if (
    event.type !== "checkout.session.completed" &&
    event.type !== "checkout.session.async_payment_succeeded"
  ) {
    return { status: "ignored", reason: "unsupported_credit_event", stripeEventId: event.id };
  }

  const session = event.data.object as Stripe.Checkout.Session;
  if (session.mode !== "payment") {
    return { status: "ignored", reason: "not_payment_checkout", stripeEventId: event.id };
  }

  return processReservedStripeWebhookEvent(event, async () => {
    await processPaidCheckoutSession(session, paymentNotificationContext(event));
  });
}

export async function processStripeSubscriptionWebhookEvent(
  event: Stripe.Event,
  stripe?: StripeSubscriptionRetriever,
): Promise<WebhookEventProcessResult> {
  if (event.type === "checkout.session.completed") {
    const session = event.data.object as Stripe.Checkout.Session;
    if (session.mode !== "subscription") {
      return { status: "ignored", reason: "not_subscription_checkout", stripeEventId: event.id };
    }

    return processReservedStripeWebhookEvent(event, async () => {
      await processSubscriptionCheckoutSession(session);
    });
  }

  switch (event.type) {
    case "invoice.paid":
    case "invoice.payment_failed":
    case "invoice.payment_action_required":
    case "customer.subscription.created":
    case "customer.subscription.updated":
    case "customer.subscription.deleted":
      break;
    default:
      return {
        status: "ignored",
        reason: "unsupported_subscription_event",
        stripeEventId: event.id,
      };
  }

  return processReservedStripeWebhookEvent(event, async () => {
    switch (event.type) {
      case "invoice.paid":
        await processPaidSubscriptionInvoice(
          event.data.object as Stripe.Invoice,
          stripe ?? getStripe(),
          paymentNotificationContext(event),
        );
        break;
      case "invoice.payment_failed":
      case "invoice.payment_action_required":
        await processSubscriptionPaymentProblem(
          event.data.object as Stripe.Invoice,
          stripe ?? getStripe(),
          paymentNotificationContext(event),
        );
        break;
      case "customer.subscription.created":
      case "customer.subscription.updated":
      case "customer.subscription.deleted":
        await processStripeSubscription(
          event.data.object as Stripe.Subscription,
          subscriptionNotificationContext(event),
          stripe ?? getStripe(),
        );
        break;
      default:
        break;
    }
  });
}

async function constructStripeWebhookEvent(
  c: Context,
  stripe: Stripe,
  webhookSecret: string,
): Promise<Stripe.Event | Response> {
  const signature = c.req.header("stripe-signature");
  if (!signature) {
    return errors.badRequest(c, "Missing stripe-signature header");
  }

  try {
    const rawBody = await c.req.text();
    return stripe.webhooks.constructEvent(rawBody, signature, webhookSecret);
  } catch (error) {
    console.error("Webhook signature verification failed:", error);
    // A signing-secret mismatch after a deploy rejects every real Stripe delivery; surface it.
    Sentry.captureException(error, {
      fingerprint: ["stripe-webhook-signature", c.req.path],
      tags: { payment_action: "verify_webhook_signature", webhook_path: c.req.path },
    });
    return errors.badRequest(c, "Invalid signature");
  }
}

const webhooksRoute = new Hono()
  /**
   * POST /webhooks/stripe
   * Handle Stripe webhook events
   */
  .post("/stripe", async (c) => {
    if (!process.env.STRIPE_SECRET_KEY || !process.env.STRIPE_WEBHOOK_SECRET) {
      console.error("Stripe webhook received but Stripe is not configured");
      return errors.serviceUnavailable(c, "Stripe is not configured.");
    }

    const stripe = getStripe();
    const event = await constructStripeWebhookEvent(c, stripe, process.env.STRIPE_WEBHOOK_SECRET);
    if (event instanceof Response) return event;

    try {
      const result = await processStripeCreditWebhookEvent(event);
      if (result.status === "already_processing")
        return errors.serviceUnavailable(c, "Webhook is still processing; retry later.");
    } catch (error) {
      console.error(`Webhook handler error for ${event.type}:`, error);
      Sentry.captureException(error, {
        tags: { payment_action: "process_credit_webhook", stripe_event_type: event.type },
      });
      return errors.internal(c, "Failed to process webhook event");
    }

    return ok(c, { received: true });
  })
  /**
   * POST /webhooks/stripe/subscriptions
   * Handle Stripe subscription webhook events
   */
  .post("/stripe/subscriptions", async (c) => {
    if (!process.env.STRIPE_SECRET_KEY || !process.env.STRIPE_SUBSCRIPTION_WEBHOOK_SECRET) {
      console.error("Stripe subscription webhook received but Stripe is not configured");
      return errors.serviceUnavailable(c, "Stripe is not configured.");
    }

    const stripe = getStripe();
    const event = await constructStripeWebhookEvent(
      c,
      stripe,
      process.env.STRIPE_SUBSCRIPTION_WEBHOOK_SECRET,
    );
    if (event instanceof Response) return event;

    try {
      const result = await processStripeSubscriptionWebhookEvent(event, stripe);
      if (result.status === "already_processing")
        return errors.serviceUnavailable(c, "Webhook is still processing; retry later.");
    } catch (error) {
      console.error(`Subscription webhook handler error for ${event.type}:`, error);
      Sentry.captureException(error, {
        tags: { payment_action: "process_subscription_webhook", stripe_event_type: event.type },
      });
      return errors.internal(c, "Failed to process webhook event");
    }

    return ok(c, { received: true });
  });

export default webhooksRoute;
