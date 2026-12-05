import { createHmac } from "node:crypto";
import { describe, expect, it, vi } from "vitest";
import { PaymentNotificationTransportAmbiguityError } from "./errors";
import {
  buildFeishuPaymentCard,
  createFeishuSignature,
  sendFeishuPaymentNotification,
} from "./feishu";
import type { PaymentNotificationPayload } from "./types";

function payload(overrides: Partial<PaymentNotificationPayload> = {}): PaymentNotificationPayload {
  return {
    version: 1,
    kind: "credit_purchase_succeeded",
    livemode: false,
    userId: "user-1",
    userEmail: "owner@example.com",
    amount: 900,
    currency: "usd",
    packageId: "starter",
    planTier: null,
    billingInterval: null,
    credits: 1000,
    occurredAt: "2026-07-18T00:00:00.000Z",
    stripeEventId: "evt_1",
    stripeSessionId: "cs_1",
    stripeInvoiceId: null,
    stripeSubscriptionId: null,
    ...overrides,
  };
}

const webhookUrl = "https://open.feishu.cn/open-apis/bot/v2/hook/private-hook";

describe("runtime Feishu payment sender", () => {
  it("keeps the payment card fixture compatible with the API sender", () => {
    expect(buildFeishuPaymentCard(payload())).toEqual({
      schema: "2.0",
      header: {
        template: "green",
        title: { tag: "plain_text", content: "[TEST] 点数包付款成功" },
      },
      body: {
        elements: [
          {
            tag: "markdown",
            content:
              "**用户：** owner@example.com\n**金额：** USD 9.00\n**点数包：** starter\n**点数：** 1,000\n**时间：** 2026/07/18 08:00:00\n**Stripe Event：** evt_1\n**Checkout Session：** cs_1",
          },
        ],
      },
    });
  });

  it("uses the existing timestamp HMAC signature fixture", async () => {
    const timestamp = 1_721_260_800;
    const secret = "signing-secret";
    const expected = createHmac("sha256", `${timestamp}\n${secret}`).update("").digest("base64");

    await expect(createFeishuSignature(timestamp, secret)).resolves.toBe(expected);
  });

  it("sends a signed card to the fixed HTTPS Feishu host", async () => {
    const fetchImpl = vi
      .fn<typeof fetch>()
      .mockResolvedValue(new Response(JSON.stringify({ code: 0 }), { status: 200 }));

    await sendFeishuPaymentNotification({
      webhookUrl,
      secret: "private-secret",
      payload: payload(),
      now: new Date("2026-07-18T00:00:00.000Z"),
      fetchImpl,
    });

    const request = fetchImpl.mock.calls[0];
    expect(request?.[0]).toBe(webhookUrl);
    const body = JSON.parse(String(request?.[1]?.body));
    expect(body).toMatchObject({
      timestamp: "1784332800",
      msg_type: "interactive",
      card: buildFeishuPaymentCard(payload()),
    });
    await expect(createFeishuSignature(1_784_332_800, "private-secret")).resolves.toBe(body.sign);
  });

  it("rejects non-Feishu URLs and validates stored payloads without exposing data", async () => {
    await expect(
      sendFeishuPaymentNotification({
        webhookUrl: "https://example.com/open-apis/bot/v2/hook/private-hook",
        secret: "private-secret",
        payload: payload(),
      }),
    ).rejects.toThrow("configuration is invalid");

    await expect(
      sendFeishuPaymentNotification({
        webhookUrl,
        secret: "private-secret",
        payload: payload({ occurredAt: "invalid" }),
      }),
    ).rejects.toThrow("payload is invalid");
  });

  it("treats a server error as ambiguous instead of automatically resending", async () => {
    await expect(
      sendFeishuPaymentNotification({
        webhookUrl,
        secret: "private-secret",
        payload: payload(),
        fetchImpl: vi.fn().mockResolvedValue(new Response("accepted upstream", { status: 503 })),
      }),
    ).rejects.toBeInstanceOf(PaymentNotificationTransportAmbiguityError);
  });
});
