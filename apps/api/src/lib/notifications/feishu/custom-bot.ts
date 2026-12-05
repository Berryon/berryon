import { createHmac } from "node:crypto";

export type FeishuCard = {
  schema: "2.0";
} & Record<string, unknown>;

const ALLOWED_WEBHOOK_HOSTS = new Set(["open.feishu.cn", "open.larksuite.com"]);

export function createFeishuSignature(timestamp: number, secret: string) {
  return createHmac("sha256", `${timestamp}\n${secret}`).update("").digest("base64");
}

function validateWebhookUrl(value: string) {
  try {
    const url = new URL(value);
    if (
      url.protocol !== "https:" ||
      !ALLOWED_WEBHOOK_HOSTS.has(url.hostname) ||
      !url.pathname.startsWith("/open-apis/bot/v2/hook/")
    ) {
      throw new Error("invalid");
    }
  } catch {
    throw new Error("Invalid Feishu custom bot webhook URL");
  }
}

export async function sendFeishuCustomBotCard(options: {
  webhookUrl: string;
  secret: string;
  card: FeishuCard;
  now?: Date;
  timeoutMs?: number;
  fetchImpl?: typeof fetch;
}): Promise<void> {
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
        sign: createFeishuSignature(timestamp, options.secret),
        msg_type: "interactive",
        card: options.card,
      }),
      signal: controller.signal,
      // Workers supports manual/follow only; the !ok check below rejects redirects.
      redirect: "manual",
    });
  } catch (error) {
    const reason = error instanceof Error && error.name === "AbortError" ? "timed out" : "failed";
    throw new Error(`Feishu delivery request ${reason}`);
  } finally {
    clearTimeout(timeout);
  }

  if (!response.ok) {
    throw new Error(`Feishu delivery failed with HTTP ${response.status}`);
  }

  let result: { code?: number };
  try {
    result = (await response.json()) as { code?: number };
  } catch {
    throw new Error("Feishu delivery returned invalid JSON");
  }

  if (result.code !== 0) {
    throw new Error(`Feishu delivery rejected with code ${result.code ?? "unknown"}`);
  }
}
