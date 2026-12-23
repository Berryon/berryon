import { isDisposableEmailDomain } from "disposable-email-domains-js";
import {
  getSecurityPolicyOverrides,
  type RegistrationEmailBlockReason,
} from "./security-policy-registry";

const TRUSTED_REGISTRATION_DOMAINS = new Set([
  "126.com",
  "163.com",
  "foxmail.com",
  "gmail.com",
  "googlemail.com",
  "hey.com",
  "hotmail.com",
  "icloud.com",
  "live.com",
  "mac.com",
  "me.com",
  "msn.com",
  "outlook.com",
  "proton.me",
  "protonmail.com",
  "qq.com",
  "sina.com",
  "yahoo.com",
]);

const GMAIL_DOMAINS = new Set(["gmail.com", "googlemail.com"]);
const MICROSOFT_CONSUMER_DOMAINS = new Set(["hotmail.com", "live.com", "msn.com", "outlook.com"]);

export type { RegistrationEmailBlockReason };

export const REGISTRATION_EMAIL_DOMAIN_ERROR =
  "Please use a supported public email provider to create an account";

function splitEmail(email: string): { local: string; domain: string } | null {
  const normalized = email.trim();
  const separator = normalized.lastIndexOf("@");
  if (separator <= 0 || separator === normalized.length - 1) return null;

  return {
    local: normalized.slice(0, separator),
    domain: normalized.slice(separator + 1).toLowerCase(),
  };
}

function removeSubaddress(local: string): string {
  const separator = local.indexOf("+");
  return separator === -1 ? local : local.slice(0, separator);
}

/**
 * Canonical identity used only for free-reward deduplication.
 * Keep the original Better Auth email untouched for login and display.
 */
export function canonicalizeEmailForReward(email: string): string {
  const override = getSecurityPolicyOverrides().signupRisk?.canonicalizeEmailForReward;
  if (override) return override(email);

  const parts = splitEmail(email);
  if (!parts) return email.trim().toLowerCase();

  let { domain } = parts;
  let local = parts.local.toLowerCase();

  if (GMAIL_DOMAINS.has(domain)) {
    local = removeSubaddress(local).replace(/\./g, "");
    domain = "gmail.com";
  } else if (MICROSOFT_CONSUMER_DOMAINS.has(domain)) {
    local = removeSubaddress(local);
  }

  return `${local}@${domain}`;
}

export function getEmailDomain(email: string): string | null {
  return splitEmail(email)?.domain ?? null;
}

export function getRegistrationEmailBlockReason(
  email: string,
): RegistrationEmailBlockReason | null {
  const override = getSecurityPolicyOverrides().signupRisk?.getRegistrationEmailBlockReason;
  if (override) return override(email);

  const domain = getEmailDomain(email);
  if (!domain) return "untrusted_email_domain";
  if (isDisposableEmailDomain(domain)) return "disposable_email_domain";
  if (!TRUSTED_REGISTRATION_DOMAINS.has(domain)) return "untrusted_email_domain";
  return null;
}
