import { i18n } from "@/i18n";

interface ErrorBody {
  code?: string;
  message?: string;
}

/**
 * Map a backend presign/confirm failure to a user-facing message.
 * Recognizes the storage-quota error codes added in the canvas storage limits feature
 * and falls back to the existing generic upload error for unknown codes.
 */
export function uploadErrorMessage(error: ErrorBody | undefined, fallbackKey: string): string {
  switch (error?.code) {
    case "RATE_LIMITED":
      return i18n.t("canvas:errors.uploadRateLimited");
    case "INSUFFICIENT_STORAGE":
      return i18n.t("canvas:errors.uploadStorageFull");
    case "UPLOAD_SIZE_MISMATCH":
      return i18n.t("canvas:errors.uploadSizeMismatch");
    case "BAD_REQUEST":
      return error.message || i18n.t("canvas:errors.uploadFileTooLarge");
    default:
      return error?.message || i18n.t(fallbackKey);
  }
}
