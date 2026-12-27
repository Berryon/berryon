import type { AgentEffectSkillId } from "@repo/shared";
import type { MarketingLocale } from "../lib/i18n";

type PosterStyle = {
  id: AgentEffectSkillId;
  route: `/${AgentEffectSkillId}`;
  beforeSrc: string;
  afterSrc: string;
  alternateSrc: string;
  position: string;
  keywords: readonly string[];
  palette: readonly string[];
  copy: Record<MarketingLocale, readonly [string, string]>;
  briefs: Record<MarketingLocale, readonly [string, string]>;
};

export const posterStyles: readonly PosterStyle[] = [];
