import type Stripe from "stripe";
import { Sentry } from "../sentry";
import { appLogger } from "./logger";

/**
 * Detects Stripe webhooks that stop reaching the API. Stripe keeps
 * `pending_webhooks > 0` on an event until every subscribed endpoint has
 * acknowledged it, so an event that is still pending well after creation means
 * deliveries are failing (wrong endpoint URL, signing secret mismatch, outage).
 */

const DELIVERY_GRACE_MS = 60 * 60 * 1000;
const LOOKBACK_MS = 3 * 24 * 60 * 60 * 1000;
const MAX_EVENTS_SCANNED = 500;
export const STRIPE_WEBHOOK_HEALTH_INTERVAL_MS = 60 * 60 * 1000;
const FIRST_CHECK_DELAY_MS = 5 * 60 * 1000;

type StripeWebhookHealthClient = {
  webhookEndpoints: Pick<Stripe["webhookEndpoints"], "list">;
  events: Pick<Stripe["events"], "list">;
};

export type StripeWebhookHealthIssue =
  | { kind: "endpoint_disabled"; endpointId: string; url: string }
  | {
      kind: "undelivered_events";
      count: number;
      oldestEventId: string;
      oldestEventType: string;
      oldestCreatedAt: string;
    };

export async function checkStripeWebhookHealth(
  stripe: StripeWebhookHealthClient,
  now: Date = new Date(),
): Promise<StripeWebhookHealthIssue[]> {
  const issues: StripeWebhookHealthIssue[] = [];

  const endpoints = await stripe.webhookEndpoints.list({ limit: 100 });
  for (const endpoint of endpoints.data) {
    if (endpoint.status !== "enabled") {
      issues.push({ kind: "endpoint_disabled", endpointId: endpoint.id, url: endpoint.url });
    }
  }

  const nowSeconds = Math.floor(now.getTime() / 1000);
  const pending: Stripe.Event[] = [];
  let scanned = 0;
  for await (const event of stripe.events.list({
    created: {
      gte: nowSeconds - Math.floor(LOOKBACK_MS / 1000),
      lte: nowSeconds - Math.floor(DELIVERY_GRACE_MS / 1000),
    },
    limit: 100,
  })) {
    if (event.pending_webhooks > 0) pending.push(event);
    scanned += 1;
    if (scanned >= MAX_EVENTS_SCANNED) break;
  }

  if (pending.length > 0) {
    const oldest = pending.reduce((a, b) => (b.created < a.created ? b : a));
    issues.push({
      kind: "undelivered_events",
      count: pending.length,
      oldestEventId: oldest.id,
      oldestEventType: oldest.type,
      oldestCreatedAt: new Date(oldest.created * 1000).toISOString(),
    });
  }

  return issues;
}

export function reportStripeWebhookHealthIssues(issues: StripeWebhookHealthIssue[]): void {
  for (const issue of issues) {
    const message =
      issue.kind === "endpoint_disabled"
        ? `Stripe webhook endpoint ${issue.endpointId} is disabled`
        : `Stripe webhook deliveries are failing: ${issue.count} event(s) still undelivered after 1h`;
    appLogger.error({ issue }, message);
    Sentry.captureMessage(message, {
      level: "error",
      fingerprint: ["stripe-webhook-health", issue.kind],
      tags: { payment_action: "stripe_webhook_health", stripe_webhook_issue: issue.kind },
      extra: issue,
    });
  }
}

async function runStripeWebhookHealthCheck(getClient: () => StripeWebhookHealthClient) {
  try {
    reportStripeWebhookHealthIssues(await checkStripeWebhookHealth(getClient()));
  } catch (error) {
    appLogger.error({ err: error }, "Stripe webhook health check failed");
    Sentry.captureException(error, {
      fingerprint: ["stripe-webhook-health", "check_failed"],
      tags: { payment_action: "stripe_webhook_health" },
    });
  }
}

/** Starts the hourly check. Returns the timers so shutdown can clear them. */
export function startStripeWebhookHealthMonitor(getClient: () => StripeWebhookHealthClient) {
  let running: Promise<void> | undefined;
  const tick = () => {
    if (running) return;
    running = runStripeWebhookHealthCheck(getClient).finally(() => {
      running = undefined;
    });
  };
  const first = setTimeout(tick, FIRST_CHECK_DELAY_MS);
  const interval = setInterval(tick, STRIPE_WEBHOOK_HEALTH_INTERVAL_MS);
  first.unref();
  interval.unref();
  return { first, interval };
}
