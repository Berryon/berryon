import type { MetaFunction } from "react-router";
import { getPublicLocale } from "@/lib/public-locale";
import { createPublicPageMeta } from "@/lib/public-page-meta";
import { VideoIntentLander } from "../../../marketing/components/marketing/VideoIntentLander";
import { getVideoIntentCopy } from "../../../marketing/data/locales/video-intent-pages";
import {
  aiFilmGenerator,
  videoIntentOgPath,
  videoIntentPageLocales,
} from "../../../marketing/data/video-intent-pages";

export const handle = { indexable: true };

export const meta: MetaFunction = (args) => {
  const copy = getVideoIntentCopy("film", getPublicLocale(args.location.pathname));
  return createPublicPageMeta({
    availableLocales: videoIntentPageLocales,
    canonicalPath: aiFilmGenerator.route,
    description: copy.description,
    imagePath: videoIntentOgPath(aiFilmGenerator),
    title: copy.title,
  })(args);
};

export default function AiFilmGeneratorPage() {
  return <VideoIntentLander pageId="film" />;
}
