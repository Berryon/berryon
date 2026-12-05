import {
  PaymentNotificationConfigurationError,
  PaymentNotificationExplicitRejectionError,
  PaymentNotificationPayloadError,
  PaymentNotificationTransportAmbiguityError,
} from "./errors";
import { type PaymentNotificationPayload, paymentNotificationPayloadSchema } from "./types";

export const FEISHU_PAYMENT_WEBHOOK_HOST = "open.feishu.cn";
const FEISHU_WEBHOOK_PATH = "/open-apis/bot/v2/hook/";

export type FeishuPaymentCard = {
  schema: "2.0";
  header: {
    template: "green" | "orange" | "red";
    title: { tag: "plain_text"; content: string };
  };
  body: {
    elements: Array<{ tag: "markdown"; content: string }>;
  };
};

const CARD_PRESENTATION = {
  credit_purchase_succeeded: { template: "green", title: "点数包付款成功" },
  subscription_started: { template: "green", title: "新订阅付款成功" },
  subscription_renewed: { template: "green", title: "订阅续费成功" },
  subscription_payment_failed: { template: "red", title: "订阅扣款异常" },
  subscription_cancellation_scheduled: { template: "orange", title: "订阅已安排取消" },
  subscription_ended: { template: "red", title: "订阅已终止" },
} as const satisfies Record<
  PaymentNotificationPayload["kind"],
  { template: FeishuPaymentCard["header"]["template"]; title: string }
>;

const ZERO_DECIMAL_CURRENCIES = new Set([
  "bif",
  "clp",
  "djf",
  "gnf",
  "jpy",
  "kmf",
  "krw",
  "mga",
  "pyg",
  "rwf",
  "ugx",
  "vnd",
  "vuv",
  "xaf",
  "xof",
  "xpf",
]);

function sanitizeCardText(value: string) {
  return value.replaceAll("<", "&lt;").replaceAll(">", "&gt;");
}

function formatAmount(amount: number, currency: string) {
  const normalizedCurrency = currency.toLowerCase();
  const fractionDigits = ZERO_DECIMAL_CURRENCIES.has(normalizedCurrency) ? 0 : 2;
  const divisor = fractionDigits === 0 ? 1 : 100;
  const value = new Intl.NumberFormat("en-US", {
    minimumFractionDigits: fractionDigits,
    maximumFractionDigits: fractionDigits,
  }).format(amount / divisor);
  return `${normalizedCurrency.toUpperCase()} ${value}`;
}

function formatShanghaiTime(isoTimestamp: string) {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Shanghai",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
    hourCycle: "h23",
  }).formatToParts(new Date(isoTimestamp));
  const values = Object.fromEntries(parts.map((part) => [part.type, part.value]));
  return `${values.year}/${values.month}/${values.day} ${values.hour}:${values.minute}:${values.second}`;
}

function addLine(lines: string[], label: string, value: string | number | null) {
  if (value === null) return;
  lines.push(`**${label}：** ${sanitizeCardText(String(value))}`);
}

export function buildFeishuPaymentCard(payload: PaymentNotificationPayload): FeishuPaymentCard {
  const presentation = CARD_PRESENTATION[payload.kind];
  const lines: string[] = [];
  addLine(lines, "用户", payload.userEmail);
  if (payload.amount !== null && payload.currency) {
    addLine(lines, "金额", formatAmount(payload.amount, payload.currency));
  }
  addLine(lines, "点数包", payload.packageId);
  addLine(lines, "会员档位", payload.planTier);
  addLine(lines, "计费周期", payload.billingInterval);
  if (payload.credits !== null) {
    addLine(lines, "点数", new Intl.NumberFormat("en-US").format(payload.credits));
  }
  addLine(lines, "时间", formatShanghaiTime(payload.occurredAt));
  addLine(lines, "Stripe Event", payload.stripeEventId);
  addLine(lines, "Checkout Session", payload.stripeSessionId);
  addLine(lines, "Invoice", payload.stripeInvoiceId);
  addLine(lines, "Subscription", payload.stripeSubscriptionId);

  return {
    schema: "2.0",
    header: {
      template: presentation.template,
      title: {
        tag: "plain_text",
        content: `${payload.livemode ? "[LIVE]" : "[TEST]"} ${presentation.title}`,
      },
    },
    body: {
      elements: [{ tag: "markdown", content: lines.join("\n") }],
    },
  };
}

function bytesToBase64(bytes: Uint8Array) {
  let binary = "";
  for (const byte of bytes) binary += String.fromCharCode(byte);
  return btoa(binary);
}

export async function createFeishuSignature(timestamp: number, secret: string): Promise<string> {
  const key = await globalThis.crypto.subtle.importKey(
    "raw",
    new TextEncoder().encode(`${timestamp}\n${secret}`),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign"],
  );
  const signature = await globalThis.crypto.subtle.sign("HMAC", key, new Uint8Array());
  return bytesToBase64(new Uint8Array(signature));
}

function validateWebhookUrl(value: string) {
  try {
    const url = new URL(value);
    if (
      url.protocol !== "https:" ||
      url.hostname !== FEISHU_PAYMENT_WEBHOOK_HOST ||
      !url.pathname.startsWith(FEISHU_WEBHOOK_PATH)
    ) {
      throw new Error("invalid");
    }
  } catch {
    throw new PaymentNotificationConfigurationError();
  }
}

export type SendFeishuPaymentNotificationOptions = {
  webhookUrl: string;
  secret: string;
  payload: PaymentNotificationPayload;
  now?: Date;
  timeoutMs?: number;
  fetchImpl?: typeof fetch;
};

export async function sendFeishuPaymentNotification(
  options: SendFeishuPaymentNotificationOptions,
): Promise<void> {
  const parsedPayload = paymentNotificationPayloadSchema.safeParse(options.payload);
  if (!parsedPayload.success) throw new PaymentNotificationPayloadError();
  validateWebhookUrl(options.webhookUrl);

  const timestamp = Math.floor((options.now ?? new Date()).getTime() / 1000);
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), options.timeoutMs ?? 5_000);
  const fetchImpl = options.fetchImpl ?? fetch;
  let response: Response;

  try {
    response = await fetchImpl(options.webhookUrl, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        timestamp: String(timestamp),
        sign: await createFeishuSignature(timestamp, options.secret),
        msg_type: "interactive",
        card: buildFeishuPaymentCard(parsedPayload.data),
      }),
      signal: controller.signal,
    });
  } catch (error) {
    throw new PaymentNotificationTransportAmbiguityError(
      controller.signal.aborted
        ? "timeout"
        : `request_failed:${
            error instanceof Error ? `${error.name}:${error.message.slice(0, 80)}` : "unknown"
          }`,
    );
  } finally {
    clearTimeout(timeout);
  }

  if (!response.ok) {
    if (response.status >= 500) {
      throw new PaymentNotificationTransportAmbiguityError("server_error");
    }
    throw new PaymentNotificationExplicitRejectionError("http", response.status);
  }

  let result: { code?: unknown };
  try {
    result = (await response.json()) as { code?: unknown };
  } catch {
    throw new PaymentNotificationTransportAmbiguityError("invalid_response");
  }

  if (result.code !== 0) {
    throw new PaymentNotificationExplicitRejectionError(
      "feishu_code",
      typeof result.code === "number" ? result.code : 0,
    );
  }
}

export function createFeishuPaymentSender(options: {
  webhookUrl: string;
  secret: string;
  fetchImpl?: typeof fetch;
}): (payload: PaymentNotificationPayload) => Promise<void> {
  return (payload) =>
    sendFeishuPaymentNotification({
      webhookUrl: options.webhookUrl,
      secret: options.secret,
      fetchImpl: options.fetchImpl,
      payload,
    });
}
