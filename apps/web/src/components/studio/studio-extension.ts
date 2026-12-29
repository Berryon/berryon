import type { MarketingToolHistory } from "@repo/shared";
import type { ComponentType } from "react";
import type { StudioHistoryPage, StudioTask, StudioTemplateInput } from "./studio-api";
import type { StudioDetailField, StudioDetailImage } from "./studio-detail-fields";
import type { StudioLocale, StudioMediaKind } from "./studio-models";

export interface StudioTemplate {
  media: StudioMediaKind;
  title: Record<StudioLocale, string>;
}

export interface StudioTemplateDialogProps {
  task: StudioTask | null;
  locale: StudioLocale;
  userId: string | undefined;
  onClose: () => void;
  onSubmitted: () => void;
  onRestoreFocus: (taskId: string) => void;
}

export interface StudioExtension {
  getTemplate: (toolSlug: string) => StudioTemplate | null;
  describeTemplateInput: (
    toolSlug: string,
    input: StudioTemplateInput,
    locale: StudioLocale,
  ) => { images: StudioDetailImage[]; fields: StudioDetailField[] };
  TemplateDialog: ComponentType<StudioTemplateDialogProps>;
  loadHistoryPage?: (
    input: MarketingToolHistory,
    options: { headers: Record<string, string>; init: RequestInit },
  ) => Promise<StudioHistoryPage>;
}

export const studioExtension: StudioExtension | null = null;

export function getStudioTemplate(
  toolSlug: string | null | undefined,
  extension: StudioExtension | null = studioExtension,
): StudioTemplate | null {
  return toolSlug ? (extension?.getTemplate(toolSlug) ?? null) : null;
}
