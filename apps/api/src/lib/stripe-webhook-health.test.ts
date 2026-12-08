import type Stripe from "stripe";
import { expect, it, vi } from "vitest";
import { checkStripeWebhookHealth } from "./stripe-webhook-health";

const now = new Date("2026-12-08T12:00:00Z");
const nowSeconds = now.getTime() / 1000;

function client(input: {
  endpoints: Array<Pick<Stripe.WebhookEndpoint, "id" | "status" | "url">>;
  events: Array<Pick<Stripe.Event, "id" | "type" | "created" | "pending_webhooks">>;
}) {
  const eventsList = vi.fn(() =>
    (async function* () {
      yield* input.events;
    })(),
  );
  return {
    eventsList,
    stripe: {
      webhookEndpoints: { list: vi.fn(async () => ({ data: input.endpoints })) },
      events: { list: eventsList },
    } as unknown as Parameters<typeof checkStripeWebhookHealth>[0],
  };
}

it("reports nothing when endpoints are enabled and every event was delivered", async () => {
  const { stripe } = client({
    endpoints: [
      { id: "we_1", status: "enabled", url: "https://api.example.com/api/webhooks/stripe" },
    ],
    events: [
      { id: "evt_1", type: "invoice.paid", created: nowSeconds - 7200, pending_webhooks: 0 },
    ],
  });
  expect(await checkStripeWebhookHealth(stripe, now)).toEqual([]);
});

it("flags disabled endpoints and events still pending after the grace period", async () => {
  const { stripe, eventsList } = client({
    endpoints: [{ id: "we_1", status: "disabled", url: "https://old.example.com/hook" }],
    events: [
      { id: "evt_new", type: "invoice.paid", created: nowSeconds - 4000, pending_webhooks: 1 },
      {
        id: "evt_old",
        type: "customer.subscription.updated",
        created: nowSeconds - 90_000,
        pending_webhooks: 2,
      },
      { id: "evt_ok", type: "invoice.paid", created: nowSeconds - 5000, pending_webhooks: 0 },
    ],
  });

  expect(await checkStripeWebhookHealth(stripe, now)).toEqual([
    { kind: "endpoint_disabled", endpointId: "we_1", url: "https://old.example.com/hook" },
    {
      kind: "undelivered_events",
      count: 2,
      oldestEventId: "evt_old",
      oldestEventType: "customer.subscription.updated",
      oldestCreatedAt: new Date((nowSeconds - 90_000) * 1000).toISOString(),
    },
  ]);
  // Events younger than an hour are still inside Stripe's normal retry window.
  expect(eventsList).toHaveBeenCalledWith({
    created: { gte: nowSeconds - 3 * 24 * 3600, lte: nowSeconds - 3600 },
    limit: 100,
  });
});
