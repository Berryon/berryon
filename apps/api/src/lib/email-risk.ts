import { isDisposableEmailDomain } from "disposable-email-domains-js";
import {
  getSecurityPolicyOverrides,
  type RegistrationEmailBlockReason,
} from "./security-policy-registry";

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

export function canonicalizeEmailForReward(email: string): string {
  const override = getSecurityPolicyOverrides().signupRisk?.canonicalizeEmailForReward;
  if (override) return override(email);

  return email.trim().toLowerCase();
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
  return null;
}
