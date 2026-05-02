import type { CreditRecordType } from "@repo/shared";

export const DEFAULT_HIDDEN_CREDIT_RECORD_TYPES = ["daily_grant", "daily_expire"] as const;

const DEFAULT_HIDDEN_CREDIT_RECORD_TYPE_SET = new Set<string>(DEFAULT_HIDDEN_CREDIT_RECORD_TYPES);

export function isDefaultVisibleCreditRecordType(type: CreditRecordType): boolean {
  return !DEFAULT_HIDDEN_CREDIT_RECORD_TYPE_SET.has(type);
}
