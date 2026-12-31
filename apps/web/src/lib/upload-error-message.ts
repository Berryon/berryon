import { i18n } from "@/i18n";

interface ErrorBody {
  code?: string;
  message?: string;
}

/** Split an i18n fallback key like "canvas:errors.uploadFailed" into namespace and key. */
function splitI18nKey(value: string): { key: string; ns?: string } {
  const separator = value.indexOf(":");
  if (separator <= 0) return { key: value };
  return { ns: value.slice(0, separator), key: value.slice(separator + 1) };
}

function translateFallback(fallbackKey: string): string {
  const { key, ns } = splitI18nKey(fallbackKey);
  return ns ? i18n.t(key, { ns }) : i18n.t(key);
}

/**
 * Map a backend presign/confirm failure to a user-facing message.
 * Recognizes workspace storage quota errors and falls back to the existing
 * generic upload error for unknown codes.
 */
export function uploadErrorMessage(error: ErrorBody | undefined, fallbackKey: string): string {
  switch (error?.code) {
    case "RATE_LIMITED":
      return i18n.t("canvas:errors.uploadRateLimited");
    case "INSUFFICIENT_STORAGE":
      return i18n.t("canvas:errors.uploadStorageFull");
    case "UPLOAD_SIZE_MISMATCH":
      return i18n.t("canvas:errors.uploadSizeMismatch");
    case "UPLOAD_RELAY_UNAVAILABLE":
      return i18n.t("canvas:errors.uploadFailed");
    case "BAD_REQUEST":
      return error.message || i18n.t("canvas:errors.uploadFileTooLarge");
    default:
      return error?.message || translateFallback(fallbackKey);
  }
}
