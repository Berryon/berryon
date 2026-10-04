import { Resend } from "resend";
import { env } from "../env";

export async function sendEmail(to: string, subject: string, html: string): Promise<void> {
  if (!env.RESEND_API_KEY) {
    throw new Error("Email service not configured");
  }

  const resend = new Resend(env.RESEND_API_KEY);
  const { error } = await resend.emails.send({ from: env.EMAIL_FROM, to, subject, html });

  if (error) {
    throw new Error("Email send failed");
  }
}
