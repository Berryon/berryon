import { i18n } from "@/i18n";

export function getGenerationPreparationErrorMessage(code: string | null) {
  switch (code) {
    case "generation_input_preparation_failed":
    case "generation_attempt_preparation_failed":
    case "generation_lane_admission_failed":
    case "generation_start_failed":
      return i18n.t(`canvas:errors.generation.${code}`);
    default:
      return undefined;
  }
}
