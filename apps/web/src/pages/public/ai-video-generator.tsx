import type { MetaFunction } from "react-router";
import { getPublicLocale } from "@/lib/public-locale";
import { createPublicPageMeta } from "@/lib/public-page-meta";
import { VideoIntentLander } from "../../../marketing/components/marketing/VideoIntentLander";
import { getVideoIntentCopy } from "../../../marketing/data/locales/video-intent-pages";
import {
  aiVideoGenerator,
  videoIntentOgPath,
  videoIntentPageLocales,
} from "../../../marketing/data/video-intent-pages";

export const handle = { indexable: true };

export const meta: MetaFunction = (args) => {
  const copy = getVideoIntentCopy("generator", getPublicLocale(args.location.pathname));
  return createPublicPageMeta({
    availableLocales: videoIntentPageLocales,
    canonicalPath: aiVideoGenerator.route,
    description: copy.description,
    imagePath: videoIntentOgPath(aiVideoGenerator),
    title: copy.title,
  })(args);
};

export default function AiVideoGeneratorPage() {
  return <VideoIntentLander pageId="generator" />;
}
