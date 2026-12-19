import { Resend } from "resend";
import { env } from "../env";
import { appLogger } from "./logger";

export type TransactionalEmailResult = { id: string } | undefined;

function extractOtpCode(html: string): string {
  const match = html.match(/>(\d{4,8})</);
  return match?.[1] ?? "none";
}

export function sendEmail(
  to: string,
  subject: string,
  html: string,
): Promise<TransactionalEmailResult>;
export function sendEmail(to: string, subject: string, html: string): Promise<void>;
export async function sendEmail(
  to: string,
  subject: string,
  html: string,
  // biome-ignore lint/suspicious/noConfusingVoidType: required for Promise<void> overload compatibility with existing test spies
): Promise<{ id: string } | void> {
  if (!env.RESEND_API_KEY) {
    if (env.SELF_HOST_MODE || env.NODE_ENV === "development") {
      const label = env.SELF_HOST_MODE ? "SELF-HOST AUTH" : "DEV AUTH";
      const codeIfExtracted = extractOtpCode(html);
      appLogger.info(
        { to, subject, otp: codeIfExtracted },
        `[${label}] Delivery skipped (no RESEND_API_KEY); email to=${to} subject="${subject}" otp=${codeIfExtracted}`,
      );
      return { id: env.SELF_HOST_MODE ? "self-host-console" : "dev-console" };
    }
    throw new Error("Email service not configured");
  }

  const resend = new Resend(env.RESEND_API_KEY);
  const { data, error } = await resend.emails.send({ from: env.EMAIL_FROM, to, subject, html });

  if (error) {
    throw new Error("Email send failed");
  }
  return data ? { id: data.id } : undefined;
}
