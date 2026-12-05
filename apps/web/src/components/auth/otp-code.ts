export const OTP_CODE_LENGTH = 6;

export function normalizeOtpCode(value: string): string {
  return value.replace(/\D/g, "").slice(0, OTP_CODE_LENGTH);
}

export function isOtpCodeComplete(value: string): boolean {
  return normalizeOtpCode(value).length === OTP_CODE_LENGTH;
}

export function getOtpSlotValues(value: string): string[] {
  const normalized = normalizeOtpCode(value);
  return Array.from({ length: OTP_CODE_LENGTH }, (_, index) => normalized[index] ?? "");
}

export function getOtpErrorKey(code: string | undefined) {
  switch (code) {
    case "INVALID_OTP":
      return "invalidCode";
    case "OTP_EXPIRED":
    case "TOO_MANY_ATTEMPTS":
      return "requestNewCode";
    default:
      return undefined;
  }
}
